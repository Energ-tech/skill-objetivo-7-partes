-- =====================================================================
-- Migração 016: dashboard (agregações), perfil do próprio usuário,
-- restauração de permissões padrão e exportação LGPD.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfil: o próprio usuário altera nome e telefone
-- (profiles_admin_write só permite quem tem users/edit)
-- ---------------------------------------------------------------------
create or replace function public.update_own_profile(p_full_name text, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_full_name is null or char_length(trim(p_full_name)) not between 2 and 160 then
    raise exception 'invalid_name' using errcode = '23514';
  end if;
  if p_phone is not null and char_length(p_phone) > 30 then
    raise exception 'invalid_phone' using errcode = '23514';
  end if;
  update public.profiles
     set full_name = trim(p_full_name), phone = nullif(trim(coalesce(p_phone, '')), '')
   where id = auth.uid() and active;
end $$;
revoke execute on function public.update_own_profile(text, text) from public, anon;
grant execute on function public.update_own_profile(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Permissões: restaurar padrão de um perfil (somente administrador)
-- ---------------------------------------------------------------------
create or replace function public.reset_role_permissions(p_role public.app_role)
returns void language plpgsql security definer set search_path = public as $$
declare v_company uuid := public.current_company_id();
begin
  if v_company is null or not public.is_company_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_role = 'admin' then raise exception 'admin_locked' using errcode = '42501'; end if;
  update public.role_permissions rp
     set can_view = d.p[1], can_create = d.p[2], can_edit = d.p[3], can_delete = d.p[4]
    from (select m, public.default_permissions(p_role, m) as p
            from unnest(enum_range(null::public.app_module)) m) d
   where rp.company_id = v_company and rp.role = p_role and rp.module = d.m;
end $$;
revoke execute on function public.reset_role_permissions(public.app_role) from public, anon;
grant execute on function public.reset_role_permissions(public.app_role) to authenticated;

-- ---------------------------------------------------------------------
-- LGPD: exportação dos dados do próprio titular
-- ---------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_company uuid := public.current_company_id(); v_out jsonb;
begin
  if auth.uid() is null or v_company is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select jsonb_build_object(
    'gerado_em', now(),
    'titular', (select jsonb_build_object(
        'id', p.id, 'nome', p.full_name, 'email', p.email, 'telefone', p.phone,
        'perfil', p.role, 'ativo', p.active, 'unidade', b.name,
        'criado_em', p.created_at, 'atualizado_em', p.updated_at)
       from public.profiles p left join public.branches b on b.id = p.branch_id where p.id = auth.uid()),
    'empresa', (select jsonb_build_object('razao_social', c.name, 'nome_fantasia', c.trade_name, 'cnpj', c.cnpj)
       from public.companies c where c.id = v_company),
    'cadastro_motorista', (select jsonb_build_object('nome', d.name, 'cpf', d.cpf, 'cnh', d.cnh_number,
        'categoria', d.cnh_category, 'validade_cnh', d.cnh_expiry, 'telefone', d.phone, 'email', d.email)
       from public.drivers d where d.profile_id = auth.uid() limit 1),
    'acoes_registradas', coalesce((select jsonb_agg(jsonb_build_object(
        'data', a.created_at, 'acao', a.action, 'tabela', a.table_name, 'registro', a.record_id,
        'campos_alterados', a.changed_fields, 'descricao', a.description) order by a.created_at desc)
       from (select * from public.audit_logs
              where company_id = v_company and user_id = auth.uid()
              order by created_at desc limit 10000) a), '[]'::jsonb)
  ) into v_out;
  perform public.log_action('EXPORT', 'profiles', auth.uid()::text, 'Exportou os próprios dados (LGPD)');
  return v_out;
end $$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------------
-- Dashboard: agregações no banco (respeita RLS — security invoker)
-- ---------------------------------------------------------------------
create or replace function public.dashboard_summary(
  p_from date, p_to date, p_vehicle uuid default null, p_branch uuid default null, p_category text default null)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare v_company uuid := public.current_company_id(); v_out jsonb;
begin
  if v_company is null then return null; end if;

  with
  veh as (
    select id, status from public.vehicles
     where company_id = v_company
       and (p_vehicle is null or id = p_vehicle)
       and (p_branch is null or branch_id = p_branch)),
  months as (
    select generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month')::date as m),
  ce as (
    select * from public.cost_entries c
     where c.company_id = v_company and c.entry_date between p_from and p_to
       and (p_vehicle is null or c.vehicle_id = p_vehicle)
       and (p_branch is null or c.branch_id = p_branch)
       and (p_category is null or c.category = p_category)),
  fe as (
    select f.*, (f.fueled_at at time zone 'America/Sao_Paulo')::date as d
      from public.fuel_entries f join public.vehicles v on v.id = f.vehicle_id
     where f.company_id = v_company
       and (f.fueled_at at time zone 'America/Sao_Paulo')::date between p_from and p_to
       and (p_vehicle is null or f.vehicle_id = p_vehicle)
       and (p_branch is null or v.branch_id = p_branch)),
  wo as (
    select w.* from public.work_orders w join public.vehicles v on v.id = w.vehicle_id
     where w.company_id = v_company
       and (p_vehicle is null or w.vehicle_id = p_vehicle)
       and (p_branch is null or v.branch_id = p_branch)),
  fi as (
    select f.* from public.fines f left join public.vehicles v on v.id = f.vehicle_id
     where f.company_id = v_company and f.payment_status <> 'cancelled'
       and (p_vehicle is null or f.vehicle_id = p_vehicle)
       and (p_branch is null or v.branch_id = p_branch)),
  ti as (
    select t.* from public.tire_stats t
     where t.company_id = v_company and t.status <> 'discarded'
       and (p_vehicle is null or t.vehicle_id = p_vehicle)
       and (p_branch is null or t.branch_id = p_branch)),
  pl as (
    select s.due_status from public.maintenance_plan_status s
     where s.company_id = v_company
       and (p_vehicle is null or s.vehicle_id = p_vehicle)
       and (p_branch is null or s.branch_id = p_branch))
  select jsonb_build_object(
    'vehicles', (select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where status = 'active'),
        'maintenance', count(*) filter (where status = 'maintenance')) from veh),
    'tires', (select jsonb_build_object(
        'total', count(*),
        'problems', count(*) filter (where near_limit or irregular_wear)) from ti),
    'fines', (select jsonb_build_object(
        'pending', count(*) filter (where payment_status = 'pending'),
        'pending_amount', coalesce(sum(amount) filter (where payment_status = 'pending'), 0),
        'overdue', count(*) filter (where payment_status = 'pending' and due_date < current_date),
        'due7', count(*) filter (where payment_status = 'pending' and due_date between current_date and current_date + 7)) from fi),
    'fines_status', (select jsonb_build_object(
        'paid', count(*) filter (where payment_status = 'paid'),
        'pending', count(*) filter (where payment_status = 'pending' and (due_date is null or due_date >= current_date)),
        'overdue', count(*) filter (where payment_status = 'pending' and due_date < current_date),
        'contested', count(*) filter (where payment_status = 'contested'))
       from fi where (infraction_at at time zone 'America/Sao_Paulo')::date between p_from and p_to),
    'work_orders', (select jsonb_build_object(
        'open', count(*) filter (where status in ('open','in_progress','waiting_parts'))) from wo),
    'plans', (select jsonb_build_object(
        'due_soon', count(*) filter (where due_status = 'due_soon'),
        'overdue', count(*) filter (where due_status = 'overdue')) from pl),
    'costs', (select jsonb_build_object(
        'fuel', coalesce(sum(amount) filter (where category = 'fuel'), 0),
        'maintenance', coalesce(sum(amount) filter (where category = 'maintenance'), 0),
        'tires', coalesce(sum(amount) filter (where category = 'tires'), 0),
        'fines', coalesce(sum(amount) filter (where category = 'fines'), 0),
        'total', coalesce(sum(amount), 0),
        'entries', count(*)) from ce),
    'costs_monthly', (select coalesce(jsonb_agg(jsonb_build_object(
        'month', to_char(months.m, 'YYYY-MM'),
        'fuel', coalesce((select sum(amount) from ce where category = 'fuel' and date_trunc('month', entry_date) = months.m), 0),
        'maintenance', coalesce((select sum(amount) from ce where category = 'maintenance' and date_trunc('month', entry_date) = months.m), 0),
        'tires', coalesce((select sum(amount) from ce where category = 'tires' and date_trunc('month', entry_date) = months.m), 0),
        'fines', coalesce((select sum(amount) from ce where category = 'fines' and date_trunc('month', entry_date) = months.m), 0)
      ) order by months.m), '[]'::jsonb) from months),
    'costs_by_vehicle', (select coalesce(jsonb_agg(x order by x.total desc), '[]'::jsonb) from (
        select vehicle_id, plate, sum(amount) as total from ce where vehicle_id is not null
         group by vehicle_id, plate order by sum(amount) desc limit 10) x),
    'fuel_monthly', (select coalesce(jsonb_agg(jsonb_build_object(
        'month', to_char(months.m, 'YYYY-MM'),
        'liters', coalesce((select sum(liters) from fe where date_trunc('month', d) = months.m), 0),
        'kml', (select round(sum(distance_km) / nullif(sum(liters), 0), 2) from fe
                 where date_trunc('month', d) = months.m and km_per_liter is not null)
      ) order by months.m), '[]'::jsonb) from months),
    'wo_monthly', (select coalesce(jsonb_agg(jsonb_build_object(
        'month', to_char(months.m, 'YYYY-MM'),
        'opened', (select count(*) from wo where date_trunc('month', (opened_at at time zone 'America/Sao_Paulo')::date) = months.m),
        'completed', (select count(*) from wo where status = 'completed' and completed_at is not null
                        and date_trunc('month', (completed_at at time zone 'America/Sao_Paulo')::date) = months.m)
      ) order by months.m), '[]'::jsonb) from months)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function public.dashboard_summary(date, date, uuid, uuid, text) from public, anon;
grant execute on function public.dashboard_summary(date, date, uuid, uuid, text) to authenticated;
