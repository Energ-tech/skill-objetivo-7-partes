-- =====================================================================
-- Tubarão Express | Sistema de Gestão de Frotas
-- Migração 001: núcleo multi-tenant, perfis, permissões, auditoria,
-- notificações e anexos.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.app_role as enum (
  'admin', 'fleet_manager', 'finance', 'mechanic', 'driver', 'operator'
);

create type public.app_module as enum (
  'dashboard', 'vehicles', 'drivers', 'tires', 'fines', 'maintenance',
  'checklists', 'fuel', 'reports', 'users', 'settings', 'audit'
);

create type public.app_action as enum ('view', 'create', 'edit', 'delete');

-- ---------------------------------------------------------------------
-- Empresas (tenants) e unidades
-- ---------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  trade_name text,
  cnpj text,
  phone text,
  email text,
  city text,
  state text,
  plan text not null default 'standard',
  is_demo boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  city text,
  state text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);
create index on public.branches (company_id);

-- ---------------------------------------------------------------------
-- Perfis de usuário (1:1 com auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  full_name text not null,
  email text,
  phone text,
  role public.app_role not null default 'operator',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.profiles (company_id);

-- ---------------------------------------------------------------------
-- Matriz de permissões por empresa e perfil
-- ---------------------------------------------------------------------
create table public.role_permissions (
  company_id uuid not null references public.companies(id) on delete cascade,
  role public.app_role not null,
  module public.app_module not null,
  can_view boolean not null default false,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  primary key (company_id, role, module)
);

-- ---------------------------------------------------------------------
-- Funções auxiliares de segurança (SECURITY DEFINER, search_path fixo)
-- ---------------------------------------------------------------------
create or replace function public.current_company_id()
returns uuid language sql stable security definer set search_path = public as $$
  select company_id from public.profiles where id = auth.uid() and active
$$;

create or replace function public.current_role_name()
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.has_permission(p_module public.app_module, p_action public.app_action)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case p_action
      when 'view' then rp.can_view
      when 'create' then rp.can_create
      when 'edit' then rp.can_edit
      when 'delete' then rp.can_delete
    end
    from public.profiles p
    join public.role_permissions rp
      on rp.company_id = p.company_id and rp.role = p.role and rp.module = p_module
    where p.id = auth.uid() and p.active
  ), false)
$$;

create or replace function public.is_company_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin')
$$;

-- Permissões padrão de cada perfil
create or replace function public.default_permissions(p_role public.app_role, p_module public.app_module)
returns boolean[] language plpgsql immutable as $$
declare
  ops constant public.app_module[] := array['vehicles','drivers','tires','fines','maintenance','checklists','fuel']::public.app_module[];
begin
  -- retorna {view, create, edit, delete}
  if p_role = 'admin' then
    return array[true, true, true, true];
  elsif p_role = 'fleet_manager' then
    if p_module = any(ops) or p_module in ('dashboard','reports') then return array[true, true, true, true]; end if;
    if p_module in ('settings','audit','users') then return array[true, false, false, false]; end if;
  elsif p_role = 'finance' then
    if p_module in ('dashboard','reports','vehicles','drivers','tires','checklists','audit') then return array[true, false, false, false]; end if;
    if p_module in ('fines','fuel') then return array[true, true, true, true]; end if;
    if p_module = 'maintenance' then return array[true, false, true, false]; end if;
  elsif p_role = 'mechanic' then
    if p_module in ('maintenance','tires') then return array[true, true, true, false]; end if;
    if p_module in ('dashboard','vehicles','checklists') then return array[true, false, false, false]; end if;
  elsif p_role = 'operator' then
    if p_module in ('vehicles','drivers','tires','maintenance','checklists','fuel') then return array[true, true, true, false]; end if;
    if p_module = 'fines' then return array[true, true, false, false]; end if;
    if p_module in ('dashboard','reports') then return array[true, false, false, false]; end if;
  elsif p_role = 'driver' then
    if p_module in ('checklists','fuel') then return array[true, true, false, false]; end if;
    if p_module = 'vehicles' then return array[true, false, false, false]; end if;
  end if;
  return array[false, false, false, false];
end $$;

create or replace function public.seed_role_permissions(p_company uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.app_role; m public.app_module; d boolean[];
begin
  foreach r in array enum_range(null::public.app_role) loop
    foreach m in array enum_range(null::public.app_module) loop
      d := public.default_permissions(r, m);
      insert into public.role_permissions (company_id, role, module, can_view, can_create, can_edit, can_delete)
      values (p_company, r, m, d[1], d[2], d[3], d[4])
      on conflict (company_id, role, module) do nothing;
    end loop;
  end loop;
end $$;

create or replace function public.companies_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.seed_role_permissions(new.id);
  insert into public.branches (company_id, name) values (new.id, 'Matriz') on conflict do nothing;
  return new;
end $$;
create trigger companies_after_insert after insert on public.companies
  for each row execute function public.companies_after_insert();

-- ---------------------------------------------------------------------
-- updated_at genérico
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger trg_companies_updated before update on public.companies for each row execute function public.set_updated_at();
create trigger trg_branches_updated before update on public.branches for each row execute function public.set_updated_at();
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Auditoria (histórico de alterações / registro de ações)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid,
  user_name text,
  table_name text not null,
  record_id text,
  action text not null check (action in ('INSERT','UPDATE','DELETE','LOGIN','EXPORT','CUSTOM')),
  old_data jsonb,
  new_data jsonb,
  changed_fields text[],
  description text,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (company_id, created_at desc);
create index on public.audit_logs (company_id, table_name, record_id);

create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb; v_new jsonb; v_company uuid; v_id text; v_fields text[]; v_name text;
begin
  if tg_op in ('UPDATE','DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then v_new := to_jsonb(new); end if;
  v_company := coalesce((v_new->>'company_id')::uuid, (v_old->>'company_id')::uuid);
  v_id := coalesce(v_new->>'id', v_old->>'id');
  if v_company is null then return coalesce(new, old); end if;
  -- Exclusão em cascata da própria empresa: não há onde registrar
  if tg_op = 'DELETE' and not exists (select 1 from public.companies where id = v_company) then
    return old;
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(key) into v_fields
    from jsonb_each(v_new) n
    where n.key not in ('updated_at') and n.value is distinct from (v_old -> n.key);
    if v_fields is null then return new; end if;
  end if;
  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.audit_logs (company_id, user_id, user_name, table_name, record_id, action, old_data, new_data, changed_fields)
  values (v_company, auth.uid(), v_name, tg_table_name, v_id, tg_op, v_old, v_new, v_fields);
  return coalesce(new, old);
end $$;

create or replace function public.log_action(p_action text, p_table text, p_record text, p_description text)
returns void language plpgsql security definer set search_path = public as $$
declare v_company uuid := public.current_company_id(); v_name text;
begin
  if v_company is null then return; end if;
  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.audit_logs (company_id, user_id, user_name, table_name, record_id, action, description)
  values (v_company, auth.uid(), v_name, p_table, p_record, p_action, left(p_description, 500));
end $$;

create trigger audit_branches after insert or update or delete on public.branches for each row execute function public.audit_trigger();
create trigger audit_profiles after insert or update or delete on public.profiles for each row execute function public.audit_trigger();
create trigger audit_role_permissions after update on public.role_permissions for each row execute function public.audit_trigger();
create trigger audit_companies after update on public.companies for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- Notificações internas (alertas)
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade, -- null = para toda a empresa
  module public.app_module not null,
  severity text not null default 'info' check (severity in ('info','warning','critical')),
  title text not null,
  body text,
  link text,
  entity_type text,
  entity_id uuid,
  dedupe_key text,
  read_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index notifications_dedupe on public.notifications (company_id, dedupe_key) where dedupe_key is not null;
create index on public.notifications (company_id, created_at desc);

-- ---------------------------------------------------------------------
-- Anexos genéricos (arquivos no Supabase Storage)
-- ---------------------------------------------------------------------
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  category text,
  bucket text not null default 'documents',
  path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.attachments (company_id, entity_type, entity_id);
create trigger audit_attachments after insert or delete on public.attachments for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- Leads do site institucional
-- ---------------------------------------------------------------------
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) <= 160),
  phone text,
  company text,
  fleet_size text,
  message text check (char_length(message) <= 2000),
  consent boolean not null default false,
  source text default 'site',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Onboarding: cria empresa + perfil administrador para o usuário logado
-- ---------------------------------------------------------------------
create or replace function public.create_company_with_admin(p_company_name text, p_full_name text, p_cnpj text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_email text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'profile_already_exists';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into public.companies (name, cnpj, email) values (p_company_name, p_cnpj, v_email) returning id into v_company;
  insert into public.profiles (id, company_id, full_name, email, role, branch_id)
  values (auth.uid(), v_company, p_full_name, v_email, 'admin',
          (select id from public.branches where company_id = v_company order by created_at limit 1));
  return v_company;
end $$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.companies enable row level security;
alter table public.branches enable row level security;
alter table public.profiles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.attachments enable row level security;
alter table public.leads enable row level security;

create policy companies_select on public.companies for select to authenticated
  using (id = public.current_company_id());
create policy companies_update on public.companies for update to authenticated
  using (id = public.current_company_id() and public.has_permission('settings','edit'))
  with check (id = public.current_company_id());

create policy branches_select on public.branches for select to authenticated
  using (company_id = public.current_company_id());
create policy branches_write on public.branches for all to authenticated
  using (company_id = public.current_company_id() and public.has_permission('settings','edit'))
  with check (company_id = public.current_company_id() and public.has_permission('settings','edit'));

create policy profiles_select on public.profiles for select to authenticated
  using (company_id = public.current_company_id() or id = auth.uid());
create policy profiles_admin_write on public.profiles for update to authenticated
  using (company_id = public.current_company_id() and public.has_permission('users','edit'))
  with check (company_id = public.current_company_id());
-- inserção/remoção de perfis é feita pelo servidor (service role) após checagem de permissão

create policy role_permissions_select on public.role_permissions for select to authenticated
  using (company_id = public.current_company_id());
create policy role_permissions_update on public.role_permissions for update to authenticated
  using (company_id = public.current_company_id() and public.is_company_admin())
  with check (company_id = public.current_company_id() and role <> 'admin');

create policy audit_select on public.audit_logs for select to authenticated
  using (company_id = public.current_company_id() and public.has_permission('audit','view'));

create policy notifications_select on public.notifications for select to authenticated
  using (company_id = public.current_company_id()
         and (user_id is null or user_id = auth.uid())
         and public.has_permission(module, 'view'));
create policy notifications_update on public.notifications for update to authenticated
  using (company_id = public.current_company_id() and (user_id is null or user_id = auth.uid()))
  with check (company_id = public.current_company_id());

create policy attachments_select on public.attachments for select to authenticated
  using (company_id = public.current_company_id());
create policy attachments_insert on public.attachments for insert to authenticated
  with check (company_id = public.current_company_id() and uploaded_by = auth.uid());
create policy attachments_delete on public.attachments for delete to authenticated
  using (company_id = public.current_company_id() and (uploaded_by = auth.uid() or public.is_company_admin()));

-- Leads: o site insere via servidor (service role). Leitura apenas por service role.

revoke execute on function public.seed_role_permissions(uuid) from public, anon, authenticated;
revoke execute on function public.create_company_with_admin(text, text, text) from public, anon;
grant execute on function public.create_company_with_admin(text, text, text) to authenticated;
