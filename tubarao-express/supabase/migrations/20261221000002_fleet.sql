-- =====================================================================
-- Migração 002: veículos, motoristas, pneus, multas, manutenção,
-- checklist e abastecimento.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.vehicle_type as enum (
  'truck', 'tractor', 'trailer', 'semi_trailer', 'implement', 'utility', 'car', 'bus', 'motorcycle', 'other'
);
create type public.vehicle_status as enum ('active', 'maintenance', 'inactive', 'sold');
create type public.fuel_type as enum ('diesel_s10', 'diesel_s500', 'gasoline', 'ethanol', 'flex', 'gnv', 'arla32', 'electric', 'other');

create type public.tire_status as enum ('stock', 'installed', 'maintenance', 'retreading', 'discarded');
create type public.tire_movement_type as enum (
  'purchase', 'install', 'remove', 'rotate', 'send_retread', 'return_retread',
  'send_repair', 'return_repair', 'discard', 'adjustment'
);

create type public.fine_payment_status as enum ('pending', 'paid', 'contested', 'cancelled');
create type public.fine_indication_status as enum ('not_required', 'pending', 'indicated', 'rejected');

create type public.maintenance_category as enum (
  'oil', 'filters', 'brakes', 'suspension', 'engine', 'tires', 'electrical', 'transmission', 'body', 'general', 'other'
);
create type public.work_order_type as enum ('preventive', 'corrective', 'inspection');
create type public.work_order_status as enum ('open', 'in_progress', 'waiting_parts', 'completed', 'cancelled');
create type public.work_order_priority as enum ('low', 'medium', 'high', 'urgent');

create type public.checklist_kind as enum ('departure', 'return', 'custom');

-- ---------------------------------------------------------------------
-- Motoristas
-- ---------------------------------------------------------------------
create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  profile_id uuid references public.profiles(id) on delete set null,
  name text not null check (char_length(name) between 2 and 160),
  cpf text,
  cnh_number text,
  cnh_category text,
  cnh_expiry date,
  phone text,
  email text,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, cpf)
);
create index on public.drivers (company_id);
create unique index drivers_profile_unique on public.drivers (profile_id) where profile_id is not null;

create or replace function public.current_driver_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.drivers where profile_id = auth.uid() limit 1
$$;

-- ---------------------------------------------------------------------
-- Veículos
-- ---------------------------------------------------------------------
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  plate text not null check (plate ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  type public.vehicle_type not null default 'truck',
  brand text not null,
  model text not null,
  year_manufacture int check (year_manufacture between 1950 and 2100),
  year_model int check (year_model between 1950 and 2100),
  color text,
  renavam text check (renavam is null or renavam ~ '^[0-9]{9,11}$'),
  chassis text check (chassis is null or char_length(chassis) = 17),
  fleet_number text,
  odometer_km numeric(12,1) not null default 0 check (odometer_km >= 0),
  status public.vehicle_status not null default 'active',
  fuel_type public.fuel_type,
  tank_capacity_l numeric(8,1),
  expected_km_per_l numeric(6,2),
  axle_count int check (axle_count between 1 and 12),
  tire_positions text[] not null default '{}',
  acquisition_date date,
  acquisition_value numeric(14,2),
  photo_path text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, plate)
);
create index on public.vehicles (company_id, status);

-- Relacionamento cavalo mecânico x carreta x implementos (histórico de engates)
create table public.vehicle_couplings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tractor_id uuid not null references public.vehicles(id) on delete cascade,
  trailer_id uuid not null references public.vehicles(id) on delete cascade,
  position int not null default 1,
  coupled_at timestamptz not null default now(),
  uncoupled_at timestamptz,
  notes text,
  created_by uuid default auth.uid(),
  check (tractor_id <> trailer_id)
);
create unique index couplings_trailer_active on public.vehicle_couplings (trailer_id) where uncoupled_at is null;
create index on public.vehicle_couplings (company_id, tractor_id);

-- Documentação do veículo (CRLV, seguro, ANTT, tacógrafo...)
create table public.vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  doc_type text not null,
  number text,
  issue_date date,
  expiry_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.vehicle_documents (company_id, expiry_date);

-- Leituras de hodômetro (histórico de utilização)
create table public.odometer_readings (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  km numeric(12,1) not null check (km >= 0),
  read_at timestamptz not null default now(),
  source text not null default 'manual', -- manual | fuel | checklist | work_order | tire
  source_id uuid,
  driver_id uuid references public.drivers(id) on delete set null,
  created_by uuid default auth.uid()
);
create index on public.odometer_readings (vehicle_id, read_at desc);

create or replace function public.register_odometer(p_vehicle uuid, p_km numeric, p_source text, p_source_id uuid, p_driver uuid default null, p_at timestamptz default now())
returns void language plpgsql security definer set search_path = public as $$
declare v_company uuid;
begin
  if p_km is null then return; end if;
  select company_id into v_company from public.vehicles where id = p_vehicle;
  insert into public.odometer_readings (company_id, vehicle_id, km, read_at, source, source_id, driver_id)
  values (v_company, p_vehicle, p_km, coalesce(p_at, now()), p_source, p_source_id, p_driver);
  update public.vehicles set odometer_km = p_km where id = p_vehicle and odometer_km < p_km;
end $$;
revoke execute on function public.register_odometer(uuid, numeric, text, uuid, uuid, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Pneus
-- ---------------------------------------------------------------------
create table public.tires (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  serial_number text not null,
  fire_number text, -- número de fogo
  brand text not null,
  model text,
  size text not null, -- ex.: 295/80R22.5
  dot text,
  purchase_date date,
  purchase_value numeric(12,2) not null default 0 check (purchase_value >= 0),
  supplier text,
  initial_tread_mm numeric(4,1) not null default 18 check (initial_tread_mm > 0),
  min_tread_mm numeric(4,1) not null default 3 check (min_tread_mm >= 1.6),
  current_tread_mm numeric(4,1),
  recommended_pressure_psi numeric(5,1) default 110,
  status public.tire_status not null default 'stock',
  vehicle_id uuid references public.vehicles(id) on delete set null,
  position text,
  installed_odometer numeric(12,1),
  km_initial numeric(12,1) not null default 0,
  km_accumulated numeric(12,1) not null default 0,
  retread_count int not null default 0,
  max_retreads int not null default 2,
  expected_life_km numeric(12,1) default 120000,
  discarded_at timestamptz,
  discard_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, serial_number)
);
create unique index tires_position_unique on public.tires (vehicle_id, position) where status = 'installed';
create index on public.tires (company_id, status);

create table public.tire_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tire_id uuid not null references public.tires(id) on delete cascade,
  type public.tire_movement_type not null,
  from_vehicle_id uuid references public.vehicles(id) on delete set null,
  to_vehicle_id uuid references public.vehicles(id) on delete set null,
  from_position text,
  to_position text,
  vehicle_odometer numeric(12,1),
  km_run numeric(12,1),
  cost numeric(12,2) not null default 0,
  provider text,
  notes text,
  moved_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index on public.tire_movements (tire_id, moved_at desc);
create index on public.tire_movements (company_id, moved_at desc);

create table public.tire_inspections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tire_id uuid not null references public.tires(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  position text,
  inspected_at timestamptz not null default now(),
  tread_outer_mm numeric(4,1),
  tread_center_mm numeric(4,1),
  tread_inner_mm numeric(4,1),
  tread_mm numeric(4,1) not null, -- menor sulco medido
  pressure_psi numeric(5,1),
  is_calibration boolean not null default false,
  pressure_after_psi numeric(5,1),
  vehicle_odometer numeric(12,1),
  irregular_wear boolean not null default false,
  notes text,
  created_by uuid default auth.uid()
);
create index on public.tire_inspections (tire_id, inspected_at desc);

-- ---------------------------------------------------------------------
-- Multas
-- ---------------------------------------------------------------------
create table public.fines (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  plate text not null,
  driver_id uuid references public.drivers(id) on delete set null,
  ait_number text not null,
  authority text not null,
  infraction_code text,
  description text not null,
  location text,
  city text,
  state text,
  infraction_at timestamptz not null,
  severity text check (severity in ('leve','media','grave','gravissima')),
  points int check (points between 0 and 50),
  amount numeric(12,2) not null check (amount >= 0),
  discount_amount numeric(12,2),
  due_date date,
  indication_deadline date,
  payment_status public.fine_payment_status not null default 'pending',
  indication_status public.fine_indication_status not null default 'pending',
  paid_at date,
  paid_amount numeric(12,2),
  payment_method text,
  responsible_charge text check (responsible_charge in ('company','driver')) default 'company',
  external_source text, -- reservado para integrações futuras (DETRAN, PRF, DNIT, ANTT, SNE)
  external_id text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, ait_number, authority)
);
create index on public.fines (company_id, payment_status, due_date);

-- ---------------------------------------------------------------------
-- Manutenção
-- ---------------------------------------------------------------------
create table public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  category public.maintenance_category not null default 'general',
  default_interval_km numeric(12,1),
  default_interval_days int,
  estimated_cost numeric(12,2),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);

create table public.maintenance_plans (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  service_id uuid references public.service_catalog(id) on delete set null,
  name text not null,
  category public.maintenance_category not null default 'general',
  interval_km numeric(12,1),
  interval_days int,
  last_done_km numeric(12,1),
  last_done_at date,
  alert_before_km numeric(12,1) not null default 1000,
  alert_before_days int not null default 15,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (interval_km is not null or interval_days is not null)
);
create index on public.maintenance_plans (company_id, vehicle_id);

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  number int not null,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  type public.work_order_type not null default 'corrective',
  priority public.work_order_priority not null default 'medium',
  status public.work_order_status not null default 'open',
  problem_description text not null,
  requested_services text,
  responsible_id uuid references public.profiles(id) on delete set null,
  responsible_name text,
  workshop text,
  opened_at timestamptz not null default now(),
  due_at date,
  started_at timestamptz,
  completed_at timestamptz,
  odometer_km numeric(12,1),
  labor_cost numeric(12,2) not null default 0,
  parts_cost numeric(12,2) not null default 0,
  other_cost numeric(12,2) not null default 0,
  total_cost numeric(12,2) generated always as (labor_cost + parts_cost + other_cost) stored,
  invoice_number text,
  source text not null default 'manual' check (source in ('manual','checklist','plan','tire')),
  checklist_id uuid,
  solution_notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, number)
);
create index on public.work_orders (company_id, status);
create index on public.work_orders (vehicle_id, opened_at desc);

create table public.work_order_services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  service_id uuid references public.service_catalog(id) on delete set null,
  plan_id uuid references public.maintenance_plans(id) on delete set null,
  description text not null,
  category public.maintenance_category not null default 'general',
  cost numeric(12,2) not null default 0 check (cost >= 0),
  done boolean not null default false
);
create index on public.work_order_services (work_order_id);

create table public.work_order_parts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  name text not null,
  part_number text,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  total numeric(12,2) generated always as (quantity * unit_cost) stored
);
create index on public.work_order_parts (work_order_id);

-- Número sequencial de OS por empresa
create table public.company_counters (
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  value int not null default 0,
  primary key (company_id, name)
);
alter table public.company_counters enable row level security;

create or replace function public.next_counter(p_company uuid, p_name text)
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  insert into public.company_counters (company_id, name, value) values (p_company, p_name, 1)
  on conflict (company_id, name) do update set value = company_counters.value + 1
  returning value into v;
  return v;
end $$;
revoke execute on function public.next_counter(uuid, text) from public, anon, authenticated;

create or replace function public.work_orders_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.number is null or new.number = 0 then
    new.number := public.next_counter(new.company_id, 'work_order');
  end if;
  return new;
end $$;
create trigger work_orders_before_insert before insert on public.work_orders
  for each row execute function public.work_orders_before_insert();

-- Recalcula custo de peças a partir dos itens
create or replace function public.work_order_parts_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_wo uuid := coalesce(new.work_order_id, old.work_order_id);
begin
  update public.work_orders
     set parts_cost = coalesce((select sum(total) from public.work_order_parts where work_order_id = v_wo), 0)
   where id = v_wo;
  return coalesce(new, old);
end $$;
create trigger work_order_parts_sync after insert or update or delete on public.work_order_parts
  for each row execute function public.work_order_parts_sync();

-- Status do veículo e plano de manutenção ao mudar status da OS
create or replace function public.work_orders_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('open','in_progress','waiting_parts') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    update public.vehicles set status = 'maintenance' where id = new.vehicle_id and status = 'active';
  end if;
  if new.status in ('completed','cancelled') and tg_op = 'UPDATE' and old.status is distinct from new.status then
    if not exists (select 1 from public.work_orders where vehicle_id = new.vehicle_id and id <> new.id and status in ('open','in_progress','waiting_parts')) then
      update public.vehicles set status = 'active' where id = new.vehicle_id and status = 'maintenance';
    end if;
  end if;
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    if new.completed_at is null then
      update public.work_orders set completed_at = now() where id = new.id;
    end if;
    -- Atualiza planos preventivos vinculados aos serviços da OS
    update public.maintenance_plans mp
       set last_done_km = coalesce(new.odometer_km, (select odometer_km from public.vehicles where id = new.vehicle_id)),
           last_done_at = coalesce(new.completed_at, now())::date
     where mp.id in (select plan_id from public.work_order_services where work_order_id = new.id and plan_id is not null)
        or (mp.vehicle_id = new.vehicle_id and mp.service_id is not null and mp.service_id in
             (select service_id from public.work_order_services where work_order_id = new.id and service_id is not null));
    if new.odometer_km is not null then
      perform public.register_odometer(new.vehicle_id, new.odometer_km, 'work_order', new.id, null, coalesce(new.completed_at, now()));
    end if;
    -- Resolve notificações relacionadas
    update public.notifications set resolved_at = now()
     where entity_id = new.id and resolved_at is null;
  end if;
  return new;
end $$;
create trigger work_orders_after_change after insert or update of status on public.work_orders
  for each row execute function public.work_orders_after_change();

-- ---------------------------------------------------------------------
-- Checklist eletrônico
-- ---------------------------------------------------------------------
create table public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  kind public.checklist_kind not null default 'departure',
  vehicle_types public.vehicle_type[] not null default '{}',
  items jsonb not null default '[]'::jsonb, -- [{id, section, label, required, critical}]
  active boolean not null default true,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(items) = 'array')
);
create index on public.checklist_templates (company_id);

create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid not null, -- gerado no dispositivo (idempotência da sincronização offline)
  template_id uuid references public.checklist_templates(id) on delete set null,
  template_version int,
  kind public.checklist_kind not null,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  driver_id uuid references public.drivers(id) on delete set null,
  driver_name text not null,
  odometer_km numeric(12,1),
  performed_at timestamptz not null,
  answers jsonb not null default '[]'::jsonb, -- [{item_id, section, label, status: ok|nok|na, note, critical}]
  issues_count int not null default 0,
  has_critical_issue boolean not null default false,
  notes text,
  signature_data text, -- assinatura digital (PNG data URL)
  photo_paths text[] not null default '{}',
  latitude numeric(9,6),
  longitude numeric(9,6),
  work_order_id uuid references public.work_orders(id) on delete set null,
  sync_status text not null default 'online' check (sync_status in ('online','synced','conflict')),
  sync_notes text,
  device_created_at timestamptz,
  submitted_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (company_id, client_id)
);
create index on public.checklists (company_id, performed_at desc);
create index on public.checklists (vehicle_id, performed_at desc);

alter table public.work_orders
  add constraint work_orders_checklist_fk foreign key (checklist_id) references public.checklists(id) on delete set null;

-- ---------------------------------------------------------------------
-- Abastecimento
-- ---------------------------------------------------------------------
create table public.fuel_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  driver_id uuid references public.drivers(id) on delete set null,
  fueled_at timestamptz not null,
  odometer_km numeric(12,1) not null check (odometer_km >= 0),
  liters numeric(10,3) not null check (liters > 0),
  price_per_liter numeric(8,3) not null check (price_per_liter > 0),
  total_amount numeric(12,2) not null check (total_amount > 0),
  fuel_type public.fuel_type not null default 'diesel_s10',
  station text,
  city text,
  full_tank boolean not null default true,
  invoice_number text,
  distance_km numeric(12,1),
  km_per_liter numeric(8,2),
  cost_per_km numeric(10,4),
  flags text[] not null default '{}',
  reviewed boolean not null default false,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, client_id)
);
create index on public.fuel_entries (company_id, fueled_at desc);
create index on public.fuel_entries (vehicle_id, fueled_at desc);

-- Calcula consumo e identifica divergências
create or replace function public.fuel_entries_compute()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  prev record; v record; avg_kml numeric; v_flags text[] := '{}';
begin
  select * into v from public.vehicles where id = new.vehicle_id;
  if v.company_id is distinct from new.company_id then raise exception 'vehicle_company_mismatch'; end if;

  select odometer_km, fueled_at into prev from public.fuel_entries
   where vehicle_id = new.vehicle_id and id <> new.id and fueled_at < new.fueled_at
   order by fueled_at desc limit 1;

  new.distance_km := null; new.km_per_liter := null; new.cost_per_km := null;
  if prev.odometer_km is not null then
    if new.odometer_km <= prev.odometer_km then
      v_flags := array_append(v_flags, 'odometro_regressivo');
    else
      new.distance_km := new.odometer_km - prev.odometer_km;
      new.km_per_liter := round(new.distance_km / new.liters, 2);
      new.cost_per_km := round(new.total_amount / new.distance_km, 4);
      if new.distance_km > 3000 then v_flags := array_append(v_flags, 'distancia_elevada'); end if;
    end if;
  end if;

  if v.tank_capacity_l is not null and new.liters > v.tank_capacity_l * 1.05 then
    v_flags := array_append(v_flags, 'litros_acima_tanque');
  end if;
  if abs(new.total_amount - round(new.liters * new.price_per_liter, 2)) > greatest(1, new.total_amount * 0.01) then
    v_flags := array_append(v_flags, 'valor_divergente');
  end if;
  if new.km_per_liter is not null then
    select avg(km_per_liter) into avg_kml from (
      select km_per_liter from public.fuel_entries
       where vehicle_id = new.vehicle_id and km_per_liter is not null and id <> new.id
       order by fueled_at desc limit 10) t;
    avg_kml := coalesce(avg_kml, v.expected_km_per_l);
    if avg_kml is not null and avg_kml > 0 then
      if new.km_per_liter < avg_kml * 0.75 then v_flags := array_append(v_flags, 'consumo_abaixo_padrao');
      elsif new.km_per_liter > avg_kml * 1.35 then v_flags := array_append(v_flags, 'consumo_acima_padrao');
      end if;
    end if;
  end if;
  if exists (select 1 from public.fuel_entries where vehicle_id = new.vehicle_id and id <> new.id
               and abs(extract(epoch from (fueled_at - new.fueled_at))) < 2 * 3600) then
    v_flags := array_append(v_flags, 'abastecimento_proximo');
  end if;
  new.flags := v_flags;
  return new;
end $$;
create trigger fuel_entries_compute before insert or update of vehicle_id, fueled_at, odometer_km, liters, price_per_liter, total_amount
  on public.fuel_entries for each row execute function public.fuel_entries_compute();

create or replace function public.fuel_entries_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_plate text;
begin
  perform public.register_odometer(new.vehicle_id, new.odometer_km, 'fuel', new.id, new.driver_id, new.fueled_at);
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
create trigger fuel_entries_after after insert or update on public.fuel_entries
  for each row execute function public.fuel_entries_after();

-- ---------------------------------------------------------------------
-- Checklist: cria OS automaticamente quando há problema
-- ---------------------------------------------------------------------
create or replace function public.checklists_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_wo uuid; v_desc text; v_plate text;
begin
  perform public.register_odometer(new.vehicle_id, new.odometer_km, 'checklist', new.id, new.driver_id, new.performed_at);
  if new.issues_count > 0 then
    select string_agg('• ' || (a->>'section') || ' / ' || (a->>'label') || coalesce(': ' || nullif(a->>'note',''), ''), E'\n')
      into v_desc
      from jsonb_array_elements(new.answers) a where a->>'status' = 'nok';
    insert into public.work_orders (company_id, number, vehicle_id, type, priority, status, problem_description,
                                    requested_services, odometer_km, source, checklist_id, responsible_name)
    values (new.company_id, 0, new.vehicle_id, 'corrective',
            case when new.has_critical_issue then 'urgent'::public.work_order_priority else 'medium'::public.work_order_priority end,
            'open',
            'Problemas identificados no checklist de ' ||
              case new.kind when 'departure' then 'saída' when 'return' then 'retorno' else 'inspeção' end ||
              ' por ' || new.driver_name || E':\n' || coalesce(v_desc, ''),
            'Avaliar e corrigir itens reprovados no checklist.',
            new.odometer_km, 'checklist', new.id, null)
    returning id into v_wo;
    update public.checklists set work_order_id = v_wo where id = new.id;
    select plate into v_plate from public.vehicles where id = new.vehicle_id;
    insert into public.notifications (company_id, module, severity, title, body, link, entity_type, entity_id, dedupe_key)
    values (new.company_id, 'maintenance', case when new.has_critical_issue then 'critical' else 'warning' end,
            'Checklist com ' || new.issues_count || ' problema(s): ' || v_plate,
            'Ordem de serviço aberta automaticamente.', '/app/manutencao/os/' || v_wo, 'work_order', v_wo, 'checklist:' || new.id)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger checklists_after_insert after insert on public.checklists
  for each row execute function public.checklists_after_insert();

-- ---------------------------------------------------------------------
-- Pneus: odômetro e km acumulado
-- ---------------------------------------------------------------------
create or replace function public.tire_movements_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.vehicle_odometer is not null and coalesce(new.to_vehicle_id, new.from_vehicle_id) is not null then
    perform public.register_odometer(coalesce(new.to_vehicle_id, new.from_vehicle_id), new.vehicle_odometer, 'tire', new.id, null, new.moved_at);
  end if;
  return new;
end $$;
create trigger tire_movements_after_insert after insert on public.tire_movements
  for each row execute function public.tire_movements_after_insert();

create or replace function public.tire_inspections_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.tires set current_tread_mm = new.tread_mm where id = new.tire_id;
  return new;
end $$;
create trigger tire_inspections_after_insert after insert on public.tire_inspections
  for each row execute function public.tire_inspections_after_insert();

-- ---------------------------------------------------------------------
-- updated_at + auditoria
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['drivers','vehicles','vehicle_documents','tires','fines','service_catalog',
                           'maintenance_plans','work_orders','checklist_templates','fuel_entries'] loop
    execute format('create trigger trg_%1$s_updated before update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;
  foreach t in array array['drivers','vehicles','vehicle_couplings','vehicle_documents','tires','tire_movements',
                           'tire_inspections','fines','service_catalog','maintenance_plans','work_orders',
                           'work_order_services','work_order_parts','checklist_templates','checklists','fuel_entries'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- RLS: isolamento por empresa + matriz de permissões
-- ---------------------------------------------------------------------
create or replace function public.apply_standard_policies(p_table text, p_module public.app_module)
returns void language plpgsql as $$
begin
  execute format('alter table public.%I enable row level security', p_table);
  execute format($p$create policy %1$s_select on public.%1$I for select to authenticated
    using (company_id = public.current_company_id() and public.has_permission(%2$L, 'view'))$p$, p_table, p_module);
  execute format($p$create policy %1$s_insert on public.%1$I for insert to authenticated
    with check (company_id = public.current_company_id() and public.has_permission(%2$L, 'create'))$p$, p_table, p_module);
  execute format($p$create policy %1$s_update on public.%1$I for update to authenticated
    using (company_id = public.current_company_id() and public.has_permission(%2$L, 'edit'))
    with check (company_id = public.current_company_id())$p$, p_table, p_module);
  execute format($p$create policy %1$s_delete on public.%1$I for delete to authenticated
    using (company_id = public.current_company_id() and public.has_permission(%2$L, 'delete'))$p$, p_table, p_module);
end $$;

select public.apply_standard_policies('vehicles', 'vehicles');
select public.apply_standard_policies('vehicle_couplings', 'vehicles');
select public.apply_standard_policies('vehicle_documents', 'vehicles');
select public.apply_standard_policies('tires', 'tires');
select public.apply_standard_policies('tire_movements', 'tires');
select public.apply_standard_policies('tire_inspections', 'tires');
select public.apply_standard_policies('fines', 'fines');
select public.apply_standard_policies('service_catalog', 'maintenance');
select public.apply_standard_policies('maintenance_plans', 'maintenance');
select public.apply_standard_policies('work_orders', 'maintenance');
select public.apply_standard_policies('work_order_services', 'maintenance');
select public.apply_standard_policies('work_order_parts', 'maintenance');
select public.apply_standard_policies('checklist_templates', 'checklists');
select public.apply_standard_policies('drivers', 'drivers');

-- Leitura de odômetro: segue permissão de veículos
alter table public.odometer_readings enable row level security;
create policy odometer_select on public.odometer_readings for select to authenticated
  using (company_id = public.current_company_id() and public.has_permission('vehicles','view'));
create policy odometer_insert on public.odometer_readings for insert to authenticated
  with check (company_id = public.current_company_id() and public.has_permission('vehicles','edit'));

-- Motoristas veem o próprio cadastro (para checklist/abastecimento)
create policy drivers_self_select on public.drivers for select to authenticated
  using (profile_id = auth.uid());

-- Modelos de checklist: todos da empresa podem ler (motorista precisa preencher)
create policy checklist_templates_read_all on public.checklist_templates for select to authenticated
  using (company_id = public.current_company_id() and public.has_permission('checklists','create'));

-- Checklists e abastecimentos: motorista vê/cria apenas os próprios registros
alter table public.checklists enable row level security;
create policy checklists_select on public.checklists for select to authenticated
  using (company_id = public.current_company_id() and public.has_permission('checklists','view')
         and (public.current_role_name() <> 'driver' or submitted_by = auth.uid() or driver_id = public.current_driver_id()));
create policy checklists_insert on public.checklists for insert to authenticated
  with check (company_id = public.current_company_id() and public.has_permission('checklists','create')
              and (public.current_role_name() <> 'driver' or driver_id is not distinct from public.current_driver_id()));
create policy checklists_update on public.checklists for update to authenticated
  using (company_id = public.current_company_id() and public.has_permission('checklists','edit'))
  with check (company_id = public.current_company_id());
create policy checklists_delete on public.checklists for delete to authenticated
  using (company_id = public.current_company_id() and public.has_permission('checklists','delete'));

alter table public.fuel_entries enable row level security;
create policy fuel_select on public.fuel_entries for select to authenticated
  using (company_id = public.current_company_id() and public.has_permission('fuel','view')
         and (public.current_role_name() <> 'driver' or created_by = auth.uid() or driver_id = public.current_driver_id()));
create policy fuel_insert on public.fuel_entries for insert to authenticated
  with check (company_id = public.current_company_id() and public.has_permission('fuel','create')
              and (public.current_role_name() <> 'driver' or driver_id is not distinct from public.current_driver_id()));
create policy fuel_update on public.fuel_entries for update to authenticated
  using (company_id = public.current_company_id() and public.has_permission('fuel','edit'))
  with check (company_id = public.current_company_id());
create policy fuel_delete on public.fuel_entries for delete to authenticated
  using (company_id = public.current_company_id() and public.has_permission('fuel','delete'));
