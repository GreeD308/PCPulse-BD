-- ============================================================================
-- PCPulse BD — Admin Panel Schema Extensions, Audit Trail, Deals & Strict RLS
-- Run AFTER 001_initial_schema.sql in Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTEND EXISTING TABLES
-- ----------------------------------------------------------------------------
alter table public.products
  add column if not exists image_url text,
  add column if not exists tier text default 'Standard';

alter table public.shops
  add column if not exists address text default '',
  add column if not exists contact text default '',
  add column if not exists verified boolean not null default false;

alter table public.price_reports
  add column if not exists source_url text,
  add column if not exists flagged boolean not null default false,
  add column if not exists flag_reason text,
  add column if not exists updated_by uuid references public.profiles(id) on delete set null,
  add column if not exists edit_reason text;

-- Allow admins to update user roles via Manage Users while preventing normal
-- users from escalating their own role and preventing admins from demoting themselves.
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    if auth.role() in ('authenticated', 'anon') then
      if not public.is_admin() then
        raise exception 'Permission denied: only administrators may change user roles.';
      end if;
      if auth.uid() = old.id then
        raise exception 'Administrators cannot change their own role from the UI.';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Allow admins to update user profiles (for role management)
drop policy if exists "Only admins can update any user role" on public.profiles;
create policy "Only admins can update any user role"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. CATEGORIES TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  description text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.categories (slug, name, description, sort_order)
values
  ('cpu', 'CPU', 'Desktop processors (Intel & AMD)', 1),
  ('gpu', 'GPU', 'Discrete graphics cards (NVIDIA, AMD, Intel Arc)', 2),
  ('ram', 'RAM', 'DDR4 and DDR5 desktop memory kits', 3),
  ('ssd', 'SSD', 'NVMe M.2 and SATA solid state drives', 4),
  ('hdd', 'HDD', 'Internal desktop and NAS/surveillance hard drives', 5),
  ('motherboard', 'Motherboard', 'AMD AM4/AM5 and Intel LGA1700/LGA1851 motherboards', 6),
  ('psu', 'PSU', '80+ Bronze/Gold/ATX 3.1 power supplies', 7),
  ('monitor', 'Monitor', 'Office, esports, QHD, and 4K IPS monitors', 8),
  ('case', 'Case', 'Micro-ATX and ATX PC chassis', 9)
on conflict (slug) do nothing;

-- ----------------------------------------------------------------------------
-- 3. DEALS TABLE (Admin-curated & verified promotions)
-- ----------------------------------------------------------------------------
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  price_report_id uuid references public.price_reports(id) on delete set null,
  reported_price integer not null check (reported_price >= 100 and reported_price <= 2000000),
  reference_average integer not null check (reference_average >= 100 and reference_average <= 2000000),
  discount_pct numeric(5,1) not null default 0,
  savings_bdt integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  verified boolean not null default false,
  expires_at timestamptz,
  notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deals_verified_requires_approved check (not verified or status = 'approved')
);

create index if not exists idx_deals_status on public.deals (status, expires_at);

-- ----------------------------------------------------------------------------
-- 4. ADMIN AUDIT LOGS
-- ----------------------------------------------------------------------------
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  before_data jsonb,
  after_data jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.admin_audit_logs (created_at desc);

-- ----------------------------------------------------------------------------
-- 5. APP SETTINGS
-- ----------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values (
  'market_config',
  '{
    "exceptionalDealThresholdPct": 10,
    "minForecastObservations": 5,
    "goodBuyDeviationPct": -2.5,
    "highPriceDeviationPct": 2.5,
    "requireEvidenceForApproval": false,
    "siteNotice": "Representative BDT benchmarks and approved community reports."
  }'::jsonb
)
on conflict (key) do nothing;

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY FOR NEW TABLES
-- ----------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.deals enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.app_settings enable row level security;

create policy "Public reads active categories"
  on public.categories for select
  using (is_active = true or public.is_admin());

create policy "Only admins manage categories"
  on public.categories for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Public reads approved unexpired deals"
  on public.deals for select
  using (
    (status = 'approved' and (expires_at is null or expires_at > now()))
    or public.is_admin()
  );

create policy "Only admins manage deals"
  on public.deals for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins read or insert audit logs"
  on public.admin_audit_logs for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Public reads settings; only admins modify settings"
  on public.app_settings for select
  using (true);

create policy "Only admins write settings"
  on public.app_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
