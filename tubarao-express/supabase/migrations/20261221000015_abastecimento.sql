-- Abastecimento: evita leituras de hodômetro duplicadas quando o lançamento é apenas revisado/editado
-- sem alteração de hodômetro, data ou veículo (antes, toda atualização gerava nova leitura).
create or replace function public.fuel_entries_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_plate text;
begin
  if tg_op = 'INSERT' then
    perform public.register_odometer(new.vehicle_id, new.odometer_km, 'fuel', new.id, new.driver_id, new.fueled_at);
  elsif new.odometer_km is distinct from old.odometer_km
        or new.vehicle_id is distinct from old.vehicle_id
        or new.fueled_at is distinct from old.fueled_at then
    delete from public.odometer_readings where source = 'fuel' and source_id = new.id;
    perform public.register_odometer(new.vehicle_id, new.odometer_km, 'fuel', new.id, new.driver_id, new.fueled_at);
  end if;

  if array_length(new.flags, 1) > 0 and not new.reviewed then
    select plate into v_plate from public.vehicles where id = new.vehicle_id;
    insert into public.notifications (company_id, module, severity, title, body, link, entity_type, entity_id, dedupe_key)
    values (new.company_id, 'fuel', 'warning',
            'Abastecimento com divergência: ' || v_plate,
            'Verificar: ' || array_to_string(new.flags, ', '),
            '/app/abastecimento/' || new.id, 'fuel_entry', new.id, 'fuel:' || new.id)
    on conflict (company_id, dedupe_key) where dedupe_key is not null
    do update set body = excluded.body, resolved_at = null;
  elsif tg_op = 'UPDATE' then
    update public.notifications set resolved_at = now() where dedupe_key = 'fuel:' || new.id and resolved_at is null;
  end if;
  return new;
end $$;

-- Ao excluir um abastecimento, a notificação de divergência deixa de fazer sentido.
create or replace function public.fuel_entries_after_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.notifications set resolved_at = now() where dedupe_key = 'fuel:' || old.id and resolved_at is null;
  delete from public.odometer_readings where source = 'fuel' and source_id = old.id;
  return old;
end $$;
drop trigger if exists fuel_entries_after_delete on public.fuel_entries;
create trigger fuel_entries_after_delete after delete on public.fuel_entries
  for each row execute function public.fuel_entries_after_delete();
