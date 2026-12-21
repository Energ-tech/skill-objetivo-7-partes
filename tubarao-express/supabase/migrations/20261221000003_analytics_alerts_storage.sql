-- =====================================================================
-- Migração 003: views analíticas, motor de alertas e Storage.
-- Todas as views usam security_invoker para respeitar o RLS.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Pneus: indicadores (km rodado, custo total, CPK, vida útil)
-- ---------------------------------------------------------------------
create or replace view public.tire_stats with (security_invoker = true) as
select
  t.id,
  t.company_id,
  t.serial_number,
  t.fire_number,
  t.brand,
  t.model,
  t.size,
  t.status,
  t.vehicle_id,
  v.plate as vehicle_plate,
  t.position,
  t.purchase_value,
  t.retread_count,
  t.max_retreads,
  t.initial_tread_mm,
  t.min_tread_mm,
  t.current_tread_mm,
  t.expected_life_km,
  t.recommended_pressure_psi,
  -- km total = acumulado + rodando atualmente
  (t.km_initial + t.km_accumulated +
    case when t.status = 'installed' and v.odometer_km is not null and t.installed_odometer is not null
         then greatest(v.odometer_km - t.installed_odometer, 0) else 0 end) as km_total,
  (t.purchase_value + coalesce(m.services_cost, 0)) as total_cost,
  coalesce(m.services_cost, 0) as services_cost,
  case when (t.km_accumulated +
    case when t.status = 'installed' and v.odometer_km is not null and t.installed_odometer is not null
         then greatest(v.odometer_km - t.installed_odometer, 0) else 0 end) > 0
       then round((t.purchase_value + coalesce(m.services_cost, 0)) / (t.km_accumulated +
         case when t.status = 'installed' and v.odometer_km is not null and t.installed_odometer is not null
              then greatest(v.odometer_km - t.installed_odometer, 0) else 0 end), 4)
  end as cpk,
  case when t.current_tread_mm is not null and t.initial_tread_mm > t.min_tread_mm
       then greatest(0, least(100, round(100 * (t.current_tread_mm - t.min_tread_mm) / (t.initial_tread_mm - t.min_tread_mm))))
  end as tread_life_pct,
  (t.current_tread_mm is not null and t.current_tread_mm <= t.min_tread_mm + 1) as near_limit,
  coalesce(i.irregular_wear, false) as irregular_wear,
  i.inspected_at as last_inspection_at,
  i.pressure_psi as last_pressure_psi,
  t.branch_id
from public.tires t
left join public.vehicles v on v.id = t.vehicle_id
left join lateral (
  select sum(cost) as services_cost from public.tire_movements tm where tm.tire_id = t.id
) m on true
left join lateral (
  select irregular_wear, inspected_at, pressure_psi from public.tire_inspections ti
  where ti.tire_id = t.id order by inspected_at desc limit 1
) i on true;

-- ---------------------------------------------------------------------
-- Manutenção preventiva: próximos vencimentos
-- ---------------------------------------------------------------------
create or replace view public.maintenance_plan_status with (security_invoker = true) as
select
  mp.*,
  v.plate,
  v.odometer_km as current_km,
  v.branch_id,
  case when mp.interval_km is not null then coalesce(mp.last_done_km, 0) + mp.interval_km end as next_due_km,
  case when mp.interval_days is not null and mp.last_done_at is not null then mp.last_done_at + mp.interval_days end as next_due_date,
  case
    when mp.interval_km is not null and v.odometer_km >= coalesce(mp.last_done_km, 0) + mp.interval_km then 'overdue'
    when mp.interval_days is not null and mp.last_done_at is not null and current_date >= mp.last_done_at + mp.interval_days then 'overdue'
    when mp.interval_km is not null and v.odometer_km >= coalesce(mp.last_done_km, 0) + mp.interval_km - mp.alert_before_km then 'due_soon'
    when mp.interval_days is not null and mp.last_done_at is not null and current_date >= mp.last_done_at + mp.interval_days - mp.alert_before_days then 'due_soon'
    else 'ok'
  end as due_status
from public.maintenance_plans mp
join public.vehicles v on v.id = mp.vehicle_id
where mp.active;

-- ---------------------------------------------------------------------
-- Custos consolidados (uma linha por lançamento de custo)
-- ---------------------------------------------------------------------
create or replace view public.cost_entries with (security_invoker = true) as
select f.company_id, f.vehicle_id, v.plate, v.branch_id, 'fuel'::text as category,
       f.fueled_at::date as entry_date, f.total_amount as amount, f.id as source_id
  from public.fuel_entries f join public.vehicles v on v.id = f.vehicle_id
union all
select w.company_id, w.vehicle_id, v.plate, v.branch_id, 'maintenance',
       coalesce(w.completed_at, w.opened_at)::date, w.total_cost, w.id
  from public.work_orders w join public.vehicles v on v.id = w.vehicle_id
 where w.status <> 'cancelled' and w.total_cost > 0
union all
select t.company_id, t.vehicle_id, v.plate, v.branch_id, 'tires',
       coalesce(t.purchase_date, t.created_at::date), t.purchase_value, t.id
  from public.tires t left join public.vehicles v on v.id = t.vehicle_id
 where t.purchase_value > 0
union all
select m.company_id, coalesce(m.to_vehicle_id, m.from_vehicle_id), v.plate, v.branch_id, 'tires',
       m.moved_at::date, m.cost, m.id
  from public.tire_movements m left join public.vehicles v on v.id = coalesce(m.to_vehicle_id, m.from_vehicle_id)
 where m.cost > 0
union all
select f.company_id, f.vehicle_id, v.plate, v.branch_id, 'fines',
       coalesce(f.paid_at, f.infraction_at::date), coalesce(f.paid_amount, f.amount), f.id
  from public.fines f left join public.vehicles v on v.id = f.vehicle_id
 where f.payment_status <> 'cancelled';

-- ---------------------------------------------------------------------
-- Motor de alertas: gera/atualiza notificações com chave de deduplicação
-- ---------------------------------------------------------------------
create or replace function public.upsert_alert(
  p_company uuid, p_module public.app_module, p_severity text, p_title text, p_body text,
  p_link text, p_entity_type text, p_entity_id uuid, p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (company_id, module, severity, title, body, link, entity_type, entity_id, dedupe_key)
  values (p_company, p_module, p_severity, p_title, p_body, p_link, p_entity_type, p_entity_id, p_key)
  on conflict (company_id, dedupe_key) where dedupe_key is not null do update
    set severity = excluded.severity, title = excluded.title, body = excluded.body,
        resolved_at = null,
        read_at = case when notifications.severity <> excluded.severity then null else notifications.read_at end;
end $$;
revoke execute on function public.upsert_alert(uuid, public.app_module, text, text, text, text, text, uuid, text) from public, anon, authenticated;

create or replace function public.refresh_alerts(p_company uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  r record; v_count int := 0; v_company uuid;
  v_keys text[] := '{}';
begin
  -- Usuário autenticado só pode atualizar a própria empresa
  if auth.uid() is not null then
    v_company := public.current_company_id();
    if v_company is null then return 0; end if;
  else
    v_company := p_company;
  end if;

  -- Multas: vencidas / vencendo em 7 dias
  for r in select f.*, coalesce(v.plate, f.plate) as vplate from public.fines f left join public.vehicles v on v.id = f.vehicle_id
           where (v_company is null or f.company_id = v_company) and f.payment_status = 'pending' and f.due_date is not null
             and f.due_date <= current_date + 7 loop
    perform public.upsert_alert(r.company_id, 'fines',
      case when r.due_date < current_date then 'critical' else 'warning' end,
      case when r.due_date < current_date then 'Multa vencida: ' else 'Multa vence em breve: ' end || r.vplate,
      'AIT ' || r.ait_number || ' — vencimento ' || to_char(r.due_date, 'DD/MM/YYYY') || ' — R$ ' || to_char(r.amount, 'FM999G999G990D00'),
      '/app/multas/' || r.id, 'fine', r.id, 'fine_due:' || r.id);
    v_keys := v_keys || ('fine_due:' || r.id); v_count := v_count + 1;
  end loop;

  -- Multas: prazo de indicação de condutor
  for r in select f.*, coalesce(v.plate, f.plate) as vplate from public.fines f left join public.vehicles v on v.id = f.vehicle_id
           where (v_company is null or f.company_id = v_company) and f.indication_status = 'pending'
             and f.indication_deadline is not null and f.indication_deadline <= current_date + 5 loop
    perform public.upsert_alert(r.company_id, 'fines',
      case when r.indication_deadline < current_date then 'critical' else 'warning' end,
      'Indicação de condutor: ' || r.vplate,
      'AIT ' || r.ait_number || ' — prazo ' || to_char(r.indication_deadline, 'DD/MM/YYYY'),
      '/app/multas/' || r.id, 'fine', r.id, 'fine_ind:' || r.id);
    v_keys := v_keys || ('fine_ind:' || r.id); v_count := v_count + 1;
  end loop;

  -- Manutenção preventiva por km e por período
  for r in select s.* from public.maintenance_plan_status s
           where (v_company is null or s.company_id = v_company) and s.due_status in ('overdue','due_soon') loop
    perform public.upsert_alert(r.company_id, 'maintenance',
      case when r.due_status = 'overdue' then 'critical' else 'warning' end,
      case when r.due_status = 'overdue' then 'Manutenção vencida: ' else 'Manutenção próxima: ' end || r.plate || ' — ' || r.name,
      concat_ws(' · ',
        case when r.next_due_km is not null then 'Prevista aos ' || to_char(r.next_due_km, 'FM999G999G990') || ' km (atual ' || to_char(r.current_km, 'FM999G999G990') || ' km)' end,
        case when r.next_due_date is not null then 'Data prevista ' || to_char(r.next_due_date, 'DD/MM/YYYY') end),
      '/app/manutencao/planos', 'maintenance_plan', r.id, 'plan:' || r.id);
    v_keys := v_keys || ('plan:' || r.id); v_count := v_count + 1;
  end loop;

  -- OS atrasadas
  for r in select w.*, v.plate from public.work_orders w join public.vehicles v on v.id = w.vehicle_id
           where (v_company is null or w.company_id = v_company) and w.status in ('open','in_progress','waiting_parts')
             and w.due_at is not null and w.due_at < current_date loop
    perform public.upsert_alert(r.company_id, 'maintenance', 'warning',
      'OS #' || r.number || ' atrasada: ' || r.plate,
      'Prazo previsto ' || to_char(r.due_at, 'DD/MM/YYYY'),
      '/app/manutencao/os/' || r.id, 'work_order', r.id, 'wo_late:' || r.id);
    v_keys := v_keys || ('wo_late:' || r.id); v_count := v_count + 1;
  end loop;

  -- Pneus: sulco próximo do limite / desgaste irregular / vida útil
  for r in select * from public.tire_stats s
           where (v_company is null or s.company_id = v_company) and s.status <> 'discarded'
             and (s.near_limit or s.irregular_wear) loop
    if r.near_limit then
      perform public.upsert_alert(r.company_id, 'tires',
        case when r.current_tread_mm <= r.min_tread_mm then 'critical' else 'warning' end,
        'Pneu no limite de sulco: ' || r.serial_number,
        'Sulco atual ' || r.current_tread_mm || ' mm (mínimo ' || r.min_tread_mm || ' mm)' || coalesce(' — ' || r.vehicle_plate || ' ' || r.position, ''),
        '/app/pneus/' || r.id, 'tire', r.id, 'tire_tread:' || r.id);
      v_keys := v_keys || ('tire_tread:' || r.id);
    end if;
    if r.irregular_wear then
      perform public.upsert_alert(r.company_id, 'tires', 'warning',
        'Desgaste irregular: pneu ' || r.serial_number,
        'Verificar alinhamento, balanceamento e calibragem' || coalesce(' — ' || r.vehicle_plate || ' ' || r.position, ''),
        '/app/pneus/' || r.id, 'tire', r.id, 'tire_wear:' || r.id);
      v_keys := v_keys || ('tire_wear:' || r.id);
    end if;
    v_count := v_count + 1;
  end loop;

  -- Pressão fora do recomendado (última inspeção, tolerância 10%)
  for r in select * from public.tire_stats s
           where (v_company is null or s.company_id = v_company) and s.status = 'installed'
             and s.last_pressure_psi is not null and s.recommended_pressure_psi is not null
             and abs(s.last_pressure_psi - s.recommended_pressure_psi) > s.recommended_pressure_psi * 0.10 loop
    perform public.upsert_alert(r.company_id, 'tires', 'warning',
      'Pressão fora do padrão: pneu ' || r.serial_number,
      'Última medição ' || r.last_pressure_psi || ' psi (recomendado ' || r.recommended_pressure_psi || ' psi)' || coalesce(' — ' || r.vehicle_plate, ''),
      '/app/pneus/' || r.id, 'tire', r.id, 'tire_psi:' || r.id);
    v_keys := v_keys || ('tire_psi:' || r.id); v_count := v_count + 1;
  end loop;

  -- Documentos de veículos vencendo (30 dias)
  for r in select d.*, v.plate from public.vehicle_documents d join public.vehicles v on v.id = d.vehicle_id
           where (v_company is null or d.company_id = v_company) and d.expiry_date is not null
             and d.expiry_date <= current_date + 30 loop
    perform public.upsert_alert(r.company_id, 'vehicles',
      case when r.expiry_date < current_date then 'critical' else 'warning' end,
      'Documento ' || r.doc_type || case when r.expiry_date < current_date then ' vencido: ' else ' vencendo: ' end || r.plate,
      'Validade ' || to_char(r.expiry_date, 'DD/MM/YYYY'),
      '/app/veiculos/' || r.vehicle_id, 'vehicle_document', r.id, 'doc:' || r.id);
    v_keys := v_keys || ('doc:' || r.id); v_count := v_count + 1;
  end loop;

  -- CNH de motoristas vencendo (30 dias)
  for r in select * from public.drivers d
           where (v_company is null or d.company_id = v_company) and d.active and d.cnh_expiry is not null
             and d.cnh_expiry <= current_date + 30 loop
    perform public.upsert_alert(r.company_id, 'drivers',
      case when r.cnh_expiry < current_date then 'critical' else 'warning' end,
      'CNH ' || case when r.cnh_expiry < current_date then 'vencida: ' else 'vencendo: ' end || r.name,
      'Validade ' || to_char(r.cnh_expiry, 'DD/MM/YYYY'),
      '/app/motoristas/' || r.id, 'driver', r.id, 'cnh:' || r.id);
    v_keys := v_keys || ('cnh:' || r.id); v_count := v_count + 1;
  end loop;

  -- Resolve alertas automáticos cuja condição deixou de existir
  update public.notifications n set resolved_at = now()
   where (v_company is null or n.company_id = v_company)
     and n.resolved_at is null
     and n.dedupe_key ~ '^(fine_due|fine_ind|plan|wo_late|tire_tread|tire_wear|tire_psi|doc|cnh):'
     and not (n.dedupe_key = any(v_keys));

  return v_count;
end $$;
revoke execute on function public.refresh_alerts(uuid) from public, anon;
grant execute on function public.refresh_alerts(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Storage: buckets privados, pasta raiz = company_id
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('documents', 'documents', false, 15728640),
           ('photos', 'photos', false, 10485760)
    on conflict (id) do nothing;

    execute $p$create policy "tenant_read" on storage.objects for select to authenticated
      using (bucket_id in ('documents','photos') and (storage.foldername(name))[1] = public.current_company_id()::text)$p$;
    execute $p$create policy "tenant_insert" on storage.objects for insert to authenticated
      with check (bucket_id in ('documents','photos') and (storage.foldername(name))[1] = public.current_company_id()::text)$p$;
    execute $p$create policy "tenant_delete" on storage.objects for delete to authenticated
      using (bucket_id in ('documents','photos') and (storage.foldername(name))[1] = public.current_company_id()::text)$p$;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Agendamento (Supabase pg_cron): alertas a cada hora
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('tubarao-refresh-alerts', '15 * * * *', 'select public.refresh_alerts(null)');
  end if;
exception when others then
  raise notice 'pg_cron indisponível: agende /api/cron/alerts na Vercel';
end $$;
