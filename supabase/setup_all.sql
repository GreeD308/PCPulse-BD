-- ============================================================================
-- PCPulse BD — ONE-SHOT SETUP: migrations 001 + 002 + 003 + 004 + seed data
-- Paste this whole file into Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Run ONCE on an empty project. Generated from supabase/migrations/*.sql and supabase/seed.sql
-- ============================================================================

-- >>>>>>>>>>>>>>>>>>>> supabase/migrations/001_initial_schema.sql
-- ============================================================================
-- PCPulse BD — Initial Database Schema, Constraints, Triggers & RLS Policies
-- Target: Supabase PostgreSQL (Auth + PostgREST + Storage)
-- ============================================================================

-- Extensions
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Automatically provision a standard 'user' profile on signup.
-- Never trusts client-supplied role metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1)),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent non-service-role clients from escalating their own role via UPDATE
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    -- Allow changes only when executed from SQL Editor / service_role / postgres
    if auth.role() = 'authenticated' or auth.role() = 'anon' then
      raise exception 'Permission denied: profile role cannot be modified by clients.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists guard_profile_role_update on public.profiles;
create trigger guard_profile_role_update
  before update on public.profiles
  for each row execute function public.prevent_profile_role_escalation();

-- Helper function to verify server-side admin role safely inside RLS policies
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. SHOPS
-- ----------------------------------------------------------------------------
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  short_name text not null,
  city text not null default 'Dhaka',
  website_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. PRODUCTS
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  brand text not null,
  model text not null,
  category text not null check (
    category in ('CPU', 'GPU', 'RAM', 'SSD', 'HDD', 'Motherboard', 'PSU', 'Monitor', 'Case', 'Cooler')
  ),
  specs text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category on public.products (category);
create index if not exists idx_products_brand on public.products (brand);

-- ----------------------------------------------------------------------------
-- 4. PRICE REPORTS (Current, Historical, and User-Submitted Reports)
-- ----------------------------------------------------------------------------
create table if not exists public.price_reports (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete restrict,
  submitted_by uuid references public.profiles(id) on delete set null,
  price integer not null check (price >= 100 and price <= 2000000),
  stock_status text not null default 'In Stock' check (
    stock_status in ('In Stock', 'Limited Stock', 'Out of Stock')
  ),
  warranty text not null default 'Official Warranty',
  reported_at timestamptz not null default now() check (reported_at <= now() + interval '5 minutes'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  verified boolean not null default false,
  evidence_path text,
  notes text check (notes is null or char_length(notes) <= 500),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_price_reports_product_status_date
  on public.price_reports (product_id, status, reported_at desc);
create index if not exists idx_price_reports_shop_status
  on public.price_reports (shop_id, status);
create index if not exists idx_price_reports_submitted_by
  on public.price_reports (submitted_by, created_at desc);

-- Enforce submission defaults and prevent regular users from self-approving/verifying
create or replace function public.enforce_price_report_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    -- Authenticated non-admin clients must always enter as unverified pending reports
    if auth.role() = 'authenticated' and not public.is_admin() then
      new.submitted_by := auth.uid();
      new.status := 'pending';
      new.verified := false;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.rejection_reason := null;
    end if;
  elsif tg_op = 'UPDATE' then
    if not public.is_admin() and auth.role() = 'authenticated' then
      -- Regular users can only edit pending submissions and cannot alter moderation fields
      if old.status <> 'pending' then
        raise exception 'Only pending price reports may be edited by submitters.';
      end if;
      new.submitted_by := old.submitted_by;
      new.status := old.status;
      new.verified := old.verified;
      new.reviewed_by := old.reviewed_by;
      new.reviewed_at := old.reviewed_at;
      new.rejection_reason := old.rejection_reason;
    end if;
    -- Verified flag can only be true when approved
    if new.verified = true and new.status <> 'approved' then
      raise exception 'Only approved reports may be marked verified.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_price_report_rules on public.price_reports;
create trigger trg_enforce_price_report_rules
  before insert or update on public.price_reports
  for each row execute function public.enforce_price_report_rules();

-- ----------------------------------------------------------------------------
-- 5. PRICE ALERTS
-- ----------------------------------------------------------------------------
create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  target_price integer not null check (target_price >= 100 and target_price <= 2000000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint price_alerts_user_product_unique unique (user_id, product_id)
);

create index if not exists idx_price_alerts_user on public.price_alerts (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.shops enable row level security;
alter table public.products enable row level security;
alter table public.price_reports enable row level security;
alter table public.price_alerts enable row level security;

-- PROFILES policies
create policy "Users can view own profile or admins view all"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "Users can update own profile name"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- SHOPS policies
create policy "Public can view active shops"
  on public.shops for select
  using (is_active = true or public.is_admin());

create policy "Only admins manage shops"
  on public.shops for all
  using (public.is_admin())
  with check (public.is_admin());

-- PRODUCTS policies
create policy "Public can view active products"
  on public.products for select
  using (is_active = true or public.is_admin());

create policy "Only admins manage products"
  on public.products for all
  using (public.is_admin())
  with check (public.is_admin());

-- PRICE_REPORTS policies
create policy "Public reads approved reports; users read own; admins read all"
  on public.price_reports for select
  using (
    status = 'approved'
    or auth.uid() = submitted_by
    or public.is_admin()
  );

create policy "Authenticated users can submit pending price reports"
  on public.price_reports for insert
  to authenticated
  with check (
    auth.uid() = submitted_by
    and status = 'pending'
    and verified = false
    and reviewed_by is null
    and reviewed_at is null
  );

create policy "Users edit own pending reports; admins review any report"
  on public.price_reports for update
  to authenticated
  using (
    (auth.uid() = submitted_by and status = 'pending')
    or public.is_admin()
  )
  with check (
    (auth.uid() = submitted_by and status = 'pending' and verified = false)
    or public.is_admin()
  );

create policy "Users delete own pending or rejected reports; admins delete any"
  on public.price_reports for delete
  to authenticated
  using (
    (auth.uid() = submitted_by and status in ('pending', 'rejected'))
    or public.is_admin()
  );

-- PRICE_ALERTS policies
create policy "Users manage only their own price alerts"
  on public.price_alerts for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 7. STORAGE BUCKET & EVIDENCE POLICIES
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'price-evidence',
  'price-evidence',
  false,
  5242880, -- 5 MB max
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS: users can upload into their own <user_id>/ folder only
create policy "Authenticated users upload evidence to own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'price-evidence'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Storage RLS: owners, admins, or public (if linked to an approved report) can read evidence
create policy "Read evidence if owner, admin, or linked approved report"
  on storage.objects for select
  using (
    bucket_id = 'price-evidence'
    and (
      public.is_admin()
      or (auth.uid() is not null and (storage.foldername(name))[1] = auth.uid()::text)
      or exists (
        select 1 from public.price_reports pr
        where pr.evidence_path = name
          and pr.status = 'approved'
      )
    )
  );

-- Storage RLS: owners can delete their own unapproved evidence; admins can delete any
create policy "Users delete own evidence; admins delete any"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'price-evidence'
    and (
      public.is_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- >>>>>>>>>>>>>>>>>>>> supabase/migrations/002_admin_panel.sql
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

-- >>>>>>>>>>>>>>>>>>>> supabase/migrations/003_production_hardening.sql
-- ============================================================================
-- PCPulse BD — Production RLS Hardening & Admin Price Insert Fix
-- Run AFTER 001_initial_schema.sql and 002_admin_panel.sql in Supabase SQL Editor.
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. Fix price_reports INSERT policy so authorized admins can insert approved
--    and/or verified records directly from the Admin Panel, while standard users
--    are strictly constrained to inserting their own pending, unverified reports.
drop policy if exists "Authenticated users can submit pending price reports" on public.price_reports;
drop policy if exists "Users insert pending reports; admins insert any report" on public.price_reports;

create policy "Users insert pending reports; admins insert any report"
  on public.price_reports for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      auth.uid() = submitted_by
      and status = 'pending'
      and verified = false
      and reviewed_by is null
      and reviewed_at is null
    )
  );

-- 2. Ensure users can read their own profile and update only their full_name,
--    while admins can read and manage user profiles cleanly.
drop policy if exists "Users can view own profile or admins view all" on public.profiles;
create policy "Users can view own profile or admins view all"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Users can update own profile name" on public.profiles;
create policy "Users can update own profile name"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 3. Ensure trigger prevents non-admins from changing role & blocks self-role change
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
        raise exception 'Administrators cannot change their own role.';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 4. Ensure new user signups ALWAYS receive role = 'user' (never trusting client metadata)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1)),
    'user'
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

-- 5. Verify Storage bucket & policies exist cleanly for evidence images
drop policy if exists "Authenticated users upload evidence to own folder" on storage.objects;
create policy "Authenticated users upload evidence to own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'price-evidence'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Read evidence if owner, admin, or linked approved report" on storage.objects;
create policy "Read evidence if owner, admin, or linked approved report"
  on storage.objects for select
  using (
    bucket_id = 'price-evidence'
    and (
      public.is_admin()
      or (auth.uid() is not null and (storage.foldername(name))[1] = auth.uid()::text)
      or exists (
        select 1 from public.price_reports pr
        where pr.evidence_path = name
          and pr.status = 'approved'
      )
    )
  );

drop policy if exists "Users delete own evidence; admins delete any" on storage.objects;
create policy "Users delete own evidence; admins delete any"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'price-evidence'
    and (
      public.is_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- >>>>>>>>>>>>>>>>>>>> supabase/migrations/004_integrity_and_audit.sql
-- ============================================================================
-- PCPulse BD — 004: Category integrity, price-history preservation, tamper-proof audit log
-- Run AFTER 001, 002, 003 in the Supabase SQL Editor. Safe to run multiple times.
-- ============================================================================

-- 1. CATEGORIES: replace the hard-coded CHECK list on products.category with a
--    foreign key to public.categories(name), so admin-created categories work.
alter table public.products drop constraint if exists products_category_check;

insert into public.categories (slug, name, description, sort_order)
values ('cooler', 'Cooler', 'CPU air and liquid coolers', 10)
on conflict do nothing;

-- Any category already used by a product must exist in categories before adding the FK
insert into public.categories (slug, name, description, sort_order)
select distinct lower(regexp_replace(p.category, '[^a-zA-Z0-9]+', '-', 'g')), p.category, '', 100
from public.products p
where not exists (select 1 from public.categories c where c.name = p.category)
on conflict do nothing;

alter table public.products drop constraint if exists products_category_fkey;
alter table public.products
  add constraint products_category_fkey
  foreign key (category) references public.categories(name)
  on update cascade
  on delete restrict;

-- 2. PRICE HISTORY PRESERVATION: deleting a product must never silently wipe its
--    price history. (The app archives products/shops that have history instead.)
alter table public.price_reports drop constraint if exists price_reports_product_id_fkey;
alter table public.price_reports
  add constraint price_reports_product_id_fkey
  foreign key (product_id) references public.products(id)
  on delete restrict;

create index if not exists idx_price_reports_status_reported
  on public.price_reports (status, reported_at desc);

-- 3. AUDIT LOG: admins may read and append, never edit or delete; actor must be the caller.
drop policy if exists "Only admins read or insert audit logs" on public.admin_audit_logs;
drop policy if exists "Admins read audit logs" on public.admin_audit_logs;
drop policy if exists "Admins append own audit logs" on public.admin_audit_logs;

create policy "Admins read audit logs"
  on public.admin_audit_logs for select
  to authenticated
  using (public.is_admin());

create policy "Admins append own audit logs"
  on public.admin_audit_logs for insert
  to authenticated
  with check (public.is_admin() and actor_id = auth.uid());

-- 4. PROFILES: users may not change their own email column via the API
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
        raise exception 'Administrators cannot change their own role.';
      end if;
    end if;
  end if;
  if auth.role() in ('authenticated', 'anon') and not public.is_admin() then
    new.email := old.email;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 5. Settings notice no longer describes sample data
update public.app_settings
set value = jsonb_set(value, '{siteNotice}', '"Prices from approved shop reports and verified community submissions."')
where key = 'market_config'
  and value ->> 'siteNotice' = 'Representative BDT benchmarks and approved community reports.';

-- 6. Backfill profiles for any auth users created before the profile trigger existed
insert into public.profiles (id, email, full_name, role)
select u.id, u.email,
       coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(u.email, 'user'), '@', 1)),
       'user'
from auth.users u
on conflict (id) do nothing;

-- >>>>>>>>>>>>>>>>>>>> supabase/seed.sql
-- ============================================================================
-- PCPulse BD — Seed Data (generated from src/data/marketDataset2Yr.js)
-- Source: 2-year Bangladesh PC component BDT benchmark dataset (Q1 2025 – Q4 2026)
-- plus current shop offers around the Q4 2026 benchmark.
-- Run AFTER migrations 001–004 in the Supabase SQL Editor.
-- SAFE TO RE-RUN: every insert skips rows that already exist.
-- ============================================================================

-- 1. Categories
insert into public.categories (slug, name, description, sort_order)
values
  ('cpu', 'CPU', '', 1),
  ('gpu', 'GPU', '', 2),
  ('ram', 'RAM', '', 3),
  ('ssd', 'SSD', '', 4),
  ('hdd', 'HDD', '', 5),
  ('motherboard', 'Motherboard', '', 6),
  ('psu', 'PSU', '', 7),
  ('monitor', 'Monitor', '', 8),
  ('case', 'Case', '', 9),
  ('cooler', 'Cooler', '', 10)
on conflict do nothing;

-- 2. Shops
insert into public.shops (slug, name, short_name, city, website_url, verified)
values
  ('startech', 'Star Tech', 'Star Tech', 'Dhaka', 'https://www.startech.com.bd', true),
  ('ryans', 'Ryans Computers', 'Ryans', 'Dhaka', 'https://www.ryans.com', true),
  ('techland', 'Tech Land BD', 'Tech Land', 'Dhaka', 'https://www.techlandbd.com', true),
  ('ucc', 'UCC BD', 'UCC', 'Dhaka', 'https://www.ucc.com.bd', true),
  ('ultratech', 'UltraTech BD', 'UltraTech', 'Dhaka', 'https://www.ultratech.com.bd', true),
  ('skyland', 'Skyland Computer BD', 'Skyland', 'Dhaka', 'https://www.skyland.com.bd', true)
on conflict (slug) do nothing;

-- 3. Products (37)
insert into public.products (slug, name, brand, model, category, tier, specs)
values
  ('cpu-1', 'AMD Ryzen 5 5600 / 5600GT', 'AMD', 'Ryzen 5 5600 / 5600GT', 'CPU', 'Budget / Mainstream AM4', '6 Cores / 12 Threads • AM4 Socket • DDR4 Support • PCIe 4.0/3.0'),
  ('cpu-2', 'AMD Ryzen 5 7500F', 'AMD', 'Ryzen 5 7500F', 'CPU', 'Mid-Range AM5', '6 Cores / 12 Threads • 5.0GHz Boost • AM5 Socket • DDR5'),
  ('cpu-3', 'AMD Ryzen 7 7700', 'AMD', 'Ryzen 7 7700', 'CPU', 'Upper Mid-Range AM5', '8 Cores / 16 Threads • 5.3GHz Boost • AM5 Socket • DDR5'),
  ('cpu-4', 'AMD Ryzen 7 7800X3D', 'AMD', 'Ryzen 7 7800X3D', 'CPU', 'High-End Gaming AM5', '8 Cores / 16 Threads • 104MB 3D V-Cache • AM5 Socket • DDR5'),
  ('cpu-5', 'Intel Core i5-12400 / 12400F', 'Intel', 'Core i5-12400 / 12400F', 'CPU', 'Budget / Mainstream LGA1700', '6P Cores / 12 Threads • LGA1700 Socket • DDR4/DDR5'),
  ('cpu-6', 'Intel Core i5-14400F', 'Intel', 'Core i5-14400F', 'CPU', 'Mid-Range LGA1700', '10 Cores (6P+4E) / 16 Threads • LGA1700 Socket • DDR4/DDR5'),
  ('cpu-7', 'Intel Core i7-12700K / 14700K', 'Intel', 'Core i7-12700K / 14700K', 'CPU', 'High-End LGA1700', 'High-Core Hybrid Architecture • LGA1700 Socket • Unlocked'),
  ('cpu-8', 'Intel Core Ultra 5 225 / 245K', 'Intel', 'Core Ultra 5 225 / 245K', 'CPU', 'Mid-Range LGA1851', 'Arrow Lake Series 2 • LGA1851 Socket • DDR5 Only • NPU Built-in'),
  ('gpu-1', 'GeForce RTX 3050 6GB/8GB (MSI / ASUS / Gigabyte)', 'MSI / ASUS / Gigabyte', 'GeForce RTX 3050 6GB/8GB', 'GPU', 'Entry-Level Gaming', '6GB/8GB GDDR6 • Entry 1080p • PCIe 4.0'),
  ('gpu-2', 'GeForce RTX 4060 8GB (ZOTAC / Galax / Colorful)', 'ZOTAC / Galax / Colorful', 'GeForce RTX 4060 8GB', 'GPU', '1080p Mainstream Gaming', '8GB GDDR6 • 128-bit • DLSS 3 Frame Gen • PCIe 4.0'),
  ('gpu-3', 'GeForce RTX 5050 / 5060 8GB (PNY / MSI / ASUS)', 'PNY / MSI / ASUS', 'GeForce RTX 5050 / 5060 8GB', 'GPU', 'Next-Gen 1080p/1440p Gaming', '8GB GDDR7/GDDR6 • Blackwell Architecture • DLSS 4 • PCIe 5.0'),
  ('gpu-4', 'Radeon RX 7600 8GB (2025) / RX 9070 16GB (2026) (Sapphire / ASRock / PowerColor)', 'Sapphire / ASRock / PowerColor', 'Radeon RX 7600 8GB (2025) / RX 9070 16GB (2026)', 'GPU', 'AMD Mid-to-Upper Tier', '8GB -> 16GB GDDR6 Tier Transition • RDNA 3 / RDNA 4 • High VRAM'),
  ('gpu-5', 'Intel Arc A750 8GB (2025) / Arc B580 12GB (2026) (GUNNIR / Maxsun)', 'GUNNIR / Maxsun', 'Intel Arc A750 8GB (2025) / Arc B580 12GB (2026)', 'GPU', 'Value Mid-Range', '8GB -> 12GB GDDR6 • Xe2 Battlemage • AV1 Hardware Encode'),
  ('ram-1', '8GB DDR4 3200MHz Desktop (Corsair / TeamGroup / Kingston)', 'Corsair / TeamGroup / Kingston', '8GB DDR4 3200MHz Desktop', 'RAM', 'Budget DDR4', '8GB (1x8GB) DDR4 • 3200MT/s • Desktop UDIMM'),
  ('ram-2', '16GB DDR4 3200MHz Desktop (Corsair / G.Skill / ADATA)', 'Corsair / G.Skill / ADATA', '16GB DDR4 3200MHz Desktop', 'RAM', 'Mainstream DDR4', '16GB DDR4 • 3200MT/s • Desktop UDIMM • XMP 2.0'),
  ('ram-3', '16GB DDR5 5200–6000MHz Single Stick (ADATA XPG / TeamGroup / Crucial)', 'ADATA XPG / TeamGroup / Crucial', '16GB DDR5 5200–6000MHz Single Stick', 'RAM', 'Mainstream DDR5', '16GB (1x16GB) DDR5 • 5200–6000MT/s • XMP 3.0 / EXPO'),
  ('ram-4', '32GB (2x16GB) DDR5 6000MHz Kit (Corsair / G.Skill)', 'Corsair / G.Skill', '32GB (2x16GB) DDR5 6000MHz Kit', 'RAM', 'Enthusiast DDR5', '32GB (2x16GB) DDR5 • 6000MT/s • Dual Channel EXPO/XMP'),
  ('ssd-1', '512GB M.2 PCIe Gen3/Gen4 NVMe (HP / TeamGroup / Kingston)', 'HP / TeamGroup / Kingston', '512GB M.2 PCIe Gen3/Gen4 NVMe', 'SSD', 'Entry / Mainstream NVMe', '512GB M.2 2280 • PCIe NVMe Gen3/Gen4'),
  ('ssd-2', '1TB M.2 PCIe Gen4 NVMe (Samsung (980/990 Pro) / WD (SN770/SN850X))', 'Samsung (980/990 Pro) / WD (SN770/SN850X)', '1TB M.2 PCIe Gen4 NVMe', 'SSD', 'Performance NVMe', '1TB M.2 2280 • PCIe 4.0 x4 NVMe • High Endurance'),
  ('ssd-3', '2TB M.2 PCIe Gen4 NVMe (Samsung / Transcend / WD)', 'Samsung / Transcend / WD', '2TB M.2 PCIe Gen4 NVMe', 'SSD', 'High-Capacity NVMe', '2TB M.2 2280 • PCIe 4.0 x4 NVMe • Creator & Gaming Tier'),
  ('hdd-1', '1TB 3.5-inch 7200RPM Internal HDD (Seagate (Barracuda) / WD (Blue) / Toshiba)', 'Seagate (Barracuda) / WD (Blue) / Toshiba', '1TB 3.5-inch 7200RPM Internal HDD', 'HDD', 'Standard Desktop HDD', '1TB • 3.5" SATA III 6Gb/s • 7200RPM'),
  ('hdd-2', '2TB 3.5-inch Internal HDD (Seagate / WD)', 'Seagate / WD', '2TB 3.5-inch Internal HDD', 'HDD', 'Mid-Capacity Desktop HDD', '2TB • 3.5" SATA III 6Gb/s • 256MB Cache'),
  ('hdd-3', '4TB Surveillance / NAS HDD (WD (Purple/Red) / Seagate (SkyHawk/IronWolf))', 'WD (Purple/Red) / Seagate (SkyHawk/IronWolf)', '4TB Surveillance / NAS HDD', 'HDD', 'High-Capacity / NAS', '4TB • 3.5" SATA III • 24/7 Surveillance & NAS Rated'),
  ('mb-1', 'A520M / B450M DDR4 Micro-ATX (MSI / ASUS / Gigabyte)', 'MSI / ASUS / Gigabyte', 'A520M / B450M DDR4 Micro-ATX', 'Motherboard', 'Budget AM4', 'AM4 Socket • DDR4 • Micro-ATX • M.2 NVMe Support'),
  ('mb-2', 'B760M DDR4/DDR5 Micro-ATX (MSI / Gigabyte / ASUS)', 'MSI / Gigabyte / ASUS', 'B760M DDR4/DDR5 Micro-ATX', 'Motherboard', 'Mainstream Intel LGA1700', 'LGA1700 Socket • DDR4/DDR5 • Micro-ATX • PCIe 4.0'),
  ('mb-3', 'B650M DDR5 Micro-ATX (MSI / ASUS / Gigabyte / ASRock)', 'MSI / ASUS / Gigabyte / ASRock', 'B650M DDR5 Micro-ATX', 'Motherboard', 'Mainstream AMD AM5', 'AM5 Socket • DDR5 • Micro-ATX • PCIe 4.0/5.0 M.2'),
  ('mb-4', 'Z890 / X870E WiFi ATX (MSI / ASUS / Gigabyte)', 'MSI / ASUS / Gigabyte', 'Z890 / X870E WiFi ATX', 'Motherboard', 'Enthusiast Next-Gen', 'LGA1851 / AM5 Enthusiast • DDR5 • ATX • Wi-Fi 7 • PCIe 5.0'),
  ('psu-1', '450W–550W 80+ Bronze Non-Modular (Gigabyte / Antec / MSI)', 'Gigabyte / Antec / MSI', '450W–550W 80+ Bronze Non-Modular', 'PSU', 'Budget / Entry Gaming', '500W Class (450W–550W) • 80 PLUS Bronze • Non-Modular'),
  ('psu-2', '650W 80+ Bronze / Gold (Corsair / Antec / Gigabyte / DeepCool)', 'Corsair / Antec / Gigabyte / DeepCool', '650W 80+ Bronze / Gold', 'PSU', 'Mid-Range', '650W • 80 PLUS Bronze/Gold • Mainstream GPU Ready'),
  ('psu-3', '850W–1000W 80+ Gold ATX 3.1 Full Modular (Corsair / MSI / Gigabyte / Thermaltake)', 'Corsair / MSI / Gigabyte / Thermaltake', '850W–1000W 80+ Gold ATX 3.1 Full Modular', 'PSU', 'High-End', '850W–1000W • 80 PLUS Gold • ATX 3.1 / PCIe 5.1 • Fully Modular'),
  ('mon-1', '21.5"–22" FHD 100Hz–120Hz IPS (MSI / BenQ / LG / Dahua)', 'MSI / BenQ / LG / Dahua', '21.5"–22" FHD 100Hz–120Hz IPS', 'Monitor', 'Budget Office / Home', '21.5"–22" 1080p FHD • IPS • 100Hz–120Hz • Eye-Care'),
  ('mon-2', '23.8"–24.5" FHD 144Hz–180Hz IPS (MSI / ASUS / Gigabyte / BenQ)', 'MSI / ASUS / Gigabyte / BenQ', '23.8"–24.5" FHD 144Hz–180Hz IPS', 'Monitor', '1080p Esports / Gaming', '24" Class 1080p FHD • Rapid IPS • 144Hz–180Hz • Adaptive Sync'),
  ('mon-3', '27" QHD (2K) 180Hz–200Hz Rapid IPS (MSI / BenQ / Gigabyte / LG)', 'MSI / BenQ / Gigabyte / LG', '27" QHD (2K) 180Hz–200Hz Rapid IPS', 'Monitor', '1440p Gaming', '27" 2560×1440 QHD • Rapid IPS • 180Hz–200Hz • 1ms'),
  ('mon-4', '27" 4K UHD IPS Designer / Color-Accurate (BenQ / Dell / ASUS)', 'BenQ / Dell / ASUS', '27" 4K UHD IPS Designer / Color-Accurate', 'Monitor', 'Professional / Creative', '27" 3840×2160 4K UHD • IPS • 99% sRGB / DCI-P3 Factory Calibrated'),
  ('case-1', 'Standard Office Micro-ATX Casing (Value-Top / OVO / Revenger)', 'Value-Top / OVO / Revenger', 'Standard Office Micro-ATX Casing', 'Case', 'Entry Office', 'Micro-ATX / Mini-ITX • Compact Office Steel Chassis'),
  ('case-2', 'Mid-Tower Mesh / Panoramic Tempered Glass (3-4 ARGB Fans) (Gamdias / Monarch / PC Power / Antec)', 'Gamdias / Monarch / PC Power / Antec', 'Mid-Tower Mesh / Panoramic Tempered Glass (3-4 ARGB Fans)', 'Case', 'Mainstream Gaming', 'ATX Mid-Tower • Mesh / Panoramic Glass • 3–4 ARGB Fans Included'),
  ('case-3', 'Premium Dual-Chamber / Airflow ATX Case (Lian Li / NZXT / Corsair)', 'Lian Li / NZXT / Corsair', 'Premium Dual-Chamber / Airflow ATX Case', 'Case', 'Enthusiast', 'ATX / E-ATX Mid-Tower • Dual-Chamber Airflow • USB-C Front I/O')
on conflict (slug) do update set
  name = excluded.name,
  brand = excluded.brand,
  model = excluded.model,
  category = excluded.category,
  tier = excluded.tier,
  specs = excluded.specs;

-- 4. Approved historical + current price reports (479) — append-only, skips duplicates
insert into public.price_reports
  (product_id, shop_id, price, stock_status, warranty, reported_at, status, verified, notes, reviewed_at)
select p.id, s.id, v.price, v.stock_status, v.warranty, v.reported_at::timestamptz, 'approved', v.verified,
       'Seed: BD market benchmark dataset', now()
from (
  values
    ('cpu-1', 'startech', 13500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-1', 'ryans', 12800, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-1', 'techland', 12200, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-1', 'ucc', 11800, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-1', 'startech', 11500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-1', 'ryans', 11800, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-1', 'techland', 12000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-1', 'ucc', 12200, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-1', 'startech', 11850, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-1', 'ryans', 12000, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-1', 'techland', 12200, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-1', 'ucc', 12400, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-1', 'ultratech', 12500, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('cpu-2', 'ryans', 17500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-2', 'techland', 16500, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-2', 'ucc', 15500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-2', 'startech', 14800, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-2', 'ryans', 14200, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-2', 'techland', 14000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-2', 'ucc', 13800, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-2', 'startech', 13700, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-2', 'startech', 13500, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-2', 'ryans', 13700, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-2', 'techland', 13950, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-2', 'ucc', 14050, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-2', 'ultratech', 13300, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('cpu-3', 'techland', 28500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-3', 'ucc', 26500, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-3', 'startech', 25000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-3', 'ryans', 24000, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-3', 'techland', 23500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-3', 'ucc', 23000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-3', 'startech', 22800, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-3', 'ryans', 22500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-3', 'startech', 22500, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-3', 'ryans', 22900, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-3', 'techland', 23050, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-3', 'ucc', 21850, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-3', 'ultratech', 22150, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('cpu-4', 'ucc', 46500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-4', 'startech', 45000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-4', 'ryans', 42000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-4', 'techland', 39500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-4', 'ucc', 38000, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-4', 'startech', 36500, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-4', 'ryans', 35000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-4', 'techland', 34000, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-4', 'startech', 34600, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-4', 'ryans', 34850, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-4', 'techland', 33000, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-4', 'ucc', 33500, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-4', 'ultratech', 34000, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('cpu-5', 'startech', 14800, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-5', 'ryans', 14000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-5', 'techland', 13400, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-5', 'ucc', 12900, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-5', 'startech', 12800, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-5', 'ryans', 13000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-5', 'techland', 13200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-5', 'ucc', 13500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-5', 'startech', 13850, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-5', 'ryans', 13100, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-5', 'techland', 13300, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-5', 'ucc', 13500, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-5', 'ultratech', 13750, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('cpu-6', 'ryans', 23500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-6', 'techland', 22000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-6', 'ucc', 20500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-6', 'startech', 19500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-6', 'ryans', 18800, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-6', 'techland', 18200, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-6', 'ucc', 17800, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-6', 'startech', 17500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-6', 'startech', 17000, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-6', 'ryans', 17250, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-6', 'techland', 17500, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-6', 'ucc', 17800, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-6', 'ultratech', 17950, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('cpu-7', 'techland', 42000, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-7', 'ucc', 39500, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-7', 'startech', 37500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-7', 'ryans', 36000, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-7', 'techland', 35000, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-7', 'ucc', 34500, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-7', 'startech', 34000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-7', 'ryans', 33900, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-7', 'startech', 33400, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-7', 'ryans', 33900, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-7', 'techland', 34500, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-7', 'ucc', 34750, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-7', 'ultratech', 32900, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('cpu-8', 'ucc', 38000, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('cpu-8', 'startech', 36000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('cpu-8', 'ryans', 34500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('cpu-8', 'techland', 33000, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('cpu-8', 'ucc', 31500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('cpu-8', 'startech', 30000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('cpu-8', 'ryans', 29000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('cpu-8', 'techland', 28500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('cpu-8', 'startech', 28500, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('cpu-8', 'ryans', 29000, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('cpu-8', 'techland', 29200, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('cpu-8', 'ucc', 27650, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('cpu-8', 'ultratech', 28050, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('gpu-1', 'startech', 27500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('gpu-1', 'ryans', 26500, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('gpu-1', 'techland', 26000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('gpu-1', 'ucc', 27000, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('gpu-1', 'startech', 29500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('gpu-1', 'ryans', 32000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('gpu-1', 'techland', 34500, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('gpu-1', 'ucc', 36000, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('gpu-1', 'startech', 36650, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('gpu-1', 'ryans', 36900, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('gpu-1', 'techland', 34900, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('gpu-1', 'ucc', 35450, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('gpu-1', 'ultratech', 36000, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('gpu-2', 'ryans', 39500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('gpu-2', 'techland', 38000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('gpu-2', 'ucc', 37000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('gpu-2', 'startech', 36500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('gpu-2', 'ryans', 37500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('gpu-2', 'techland', 38500, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('gpu-2', 'ucc', 39000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('gpu-2', 'startech', 39500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('gpu-2', 'startech', 40500, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('gpu-2', 'ryans', 38300, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('gpu-2', 'techland', 38900, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('gpu-2', 'ucc', 39500, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('gpu-2', 'ultratech', 40200, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('gpu-3', 'startech', 48000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('gpu-3', 'ryans', 46500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('gpu-3', 'techland', 45500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('gpu-3', 'ucc', 45000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('gpu-3', 'startech', 44900, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('gpu-3', 'ryans', 44900, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('gpu-3', 'startech', 43550, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('gpu-3', 'ryans', 44250, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('gpu-3', 'techland', 44900, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('gpu-3', 'ucc', 45700, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('gpu-3', 'ultratech', 46000, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('gpu-4', 'ucc', 34500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('gpu-4', 'startech', 33000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('gpu-4', 'ryans', 32500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('gpu-4', 'techland', 33000, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('gpu-4', 'ucc', 98000, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('gpu-4', 'startech', 102000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('gpu-4', 'ryans', 105000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('gpu-4', 'techland', 102000, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('gpu-4', 'startech', 100450, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('gpu-4', 'ryans', 102000, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('gpu-4', 'techland', 103850, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('gpu-4', 'ucc', 104550, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('gpu-4', 'ultratech', 98950, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('gpu-5', 'startech', 28500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('gpu-5', 'ryans', 27000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('gpu-5', 'techland', 38500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('gpu-5', 'ucc', 39500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('gpu-5', 'startech', 40500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('gpu-5', 'ryans', 41000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('gpu-5', 'techland', 41400, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('gpu-5', 'ucc', 41400, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('gpu-5', 'startech', 41400, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('gpu-5', 'ryans', 42150, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('gpu-5', 'techland', 42450, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('gpu-5', 'ucc', 40150, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('gpu-5', 'ultratech', 40800, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('ram-1', 'ryans', 2800, 'In Stock', 'Lifetime', '2025-02-15T10:00:00Z', true),
    ('ram-1', 'techland', 2700, 'In Stock', 'Lifetime', '2025-05-15T10:00:00Z', true),
    ('ram-1', 'ucc', 3200, 'In Stock', 'Lifetime', '2025-08-15T10:00:00Z', true),
    ('ram-1', 'startech', 4800, 'In Stock', 'Lifetime', '2025-11-15T10:00:00Z', true),
    ('ram-1', 'ryans', 6800, 'In Stock', 'Lifetime', '2026-02-15T10:00:00Z', true),
    ('ram-1', 'techland', 7500, 'In Stock', 'Lifetime', '2026-05-15T10:00:00Z', true),
    ('ram-1', 'ucc', 6500, 'In Stock', 'Lifetime', '2026-08-15T10:00:00Z', true),
    ('ram-1', 'startech', 6000, 'In Stock', 'Lifetime', '2026-11-15T10:00:00Z', true),
    ('ram-1', 'startech', 6100, 'In Stock', 'Lifetime', '2026-12-05T09:30:00Z', true),
    ('ram-1', 'ryans', 6150, 'In Stock', 'Lifetime', '2026-12-04T09:30:00Z', true),
    ('ram-1', 'techland', 5800, 'In Stock', 'Lifetime', '2026-12-03T09:30:00Z', true),
    ('ram-1', 'ucc', 5900, 'Limited Stock', 'Lifetime', '2026-12-01T09:30:00Z', true),
    ('ram-1', 'ultratech', 6000, 'In Stock', 'Lifetime', '2026-11-28T09:30:00Z', false),
    ('ram-2', 'techland', 5200, 'In Stock', 'Lifetime', '2025-02-15T10:00:00Z', true),
    ('ram-2', 'ucc', 5000, 'In Stock', 'Lifetime', '2025-05-15T10:00:00Z', true),
    ('ram-2', 'startech', 6200, 'In Stock', 'Lifetime', '2025-08-15T10:00:00Z', true),
    ('ram-2', 'ryans', 9500, 'In Stock', 'Lifetime', '2025-11-15T10:00:00Z', true),
    ('ram-2', 'techland', 13500, 'In Stock', 'Lifetime', '2026-02-15T10:00:00Z', true),
    ('ram-2', 'ucc', 14500, 'In Stock', 'Lifetime', '2026-05-15T10:00:00Z', true),
    ('ram-2', 'startech', 12800, 'In Stock', 'Lifetime', '2026-08-15T10:00:00Z', true),
    ('ram-2', 'ryans', 12000, 'In Stock', 'Lifetime', '2026-11-15T10:00:00Z', true),
    ('ram-2', 'startech', 12300, 'In Stock', 'Lifetime', '2026-12-05T09:30:00Z', true),
    ('ram-2', 'ryans', 11650, 'In Stock', 'Lifetime', '2026-12-04T09:30:00Z', true),
    ('ram-2', 'techland', 11800, 'In Stock', 'Lifetime', '2026-12-03T09:30:00Z', true),
    ('ram-2', 'ucc', 12000, 'Limited Stock', 'Lifetime', '2026-12-01T09:30:00Z', true),
    ('ram-2', 'ultratech', 12200, 'In Stock', 'Lifetime', '2026-11-28T09:30:00Z', false),
    ('ram-3', 'ucc', 7200, 'In Stock', 'Lifetime', '2025-02-15T10:00:00Z', true),
    ('ram-3', 'startech', 6950, 'In Stock', 'Lifetime', '2025-05-15T10:00:00Z', true),
    ('ram-3', 'ryans', 9500, 'In Stock', 'Lifetime', '2025-08-15T10:00:00Z', true),
    ('ram-3', 'techland', 16500, 'In Stock', 'Lifetime', '2025-11-15T10:00:00Z', true),
    ('ram-3', 'ucc', 26000, 'In Stock', 'Lifetime', '2026-02-15T10:00:00Z', true),
    ('ram-3', 'startech', 29500, 'In Stock', 'Lifetime', '2026-05-15T10:00:00Z', true),
    ('ram-3', 'ryans', 26500, 'In Stock', 'Lifetime', '2026-08-15T10:00:00Z', true),
    ('ram-3', 'techland', 25000, 'In Stock', 'Lifetime', '2026-11-15T10:00:00Z', true),
    ('ram-3', 'startech', 24250, 'In Stock', 'Lifetime', '2026-12-05T09:30:00Z', true),
    ('ram-3', 'ryans', 24650, 'In Stock', 'Lifetime', '2026-12-04T09:30:00Z', true),
    ('ram-3', 'techland', 25000, 'In Stock', 'Lifetime', '2026-12-03T09:30:00Z', true),
    ('ram-3', 'ucc', 25450, 'Limited Stock', 'Lifetime', '2026-12-01T09:30:00Z', true),
    ('ram-3', 'ultratech', 25600, 'In Stock', 'Lifetime', '2026-11-28T09:30:00Z', false),
    ('ram-4', 'startech', 15500, 'In Stock', 'Lifetime', '2025-02-15T10:00:00Z', true),
    ('ram-4', 'ryans', 14800, 'In Stock', 'Lifetime', '2025-05-15T10:00:00Z', true),
    ('ram-4', 'techland', 19500, 'In Stock', 'Lifetime', '2025-08-15T10:00:00Z', true),
    ('ram-4', 'ucc', 34000, 'In Stock', 'Lifetime', '2025-11-15T10:00:00Z', true),
    ('ram-4', 'startech', 52000, 'In Stock', 'Lifetime', '2026-02-15T10:00:00Z', true),
    ('ram-4', 'ryans', 58000, 'In Stock', 'Lifetime', '2026-05-15T10:00:00Z', true),
    ('ram-4', 'techland', 54000, 'In Stock', 'Lifetime', '2026-08-15T10:00:00Z', true),
    ('ram-4', 'ucc', 51000, 'In Stock', 'Lifetime', '2026-11-15T10:00:00Z', true),
    ('ram-4', 'startech', 50250, 'In Stock', 'Lifetime', '2026-12-05T09:30:00Z', true),
    ('ram-4', 'ryans', 51000, 'In Stock', 'Lifetime', '2026-12-04T09:30:00Z', true),
    ('ram-4', 'techland', 51900, 'In Stock', 'Lifetime', '2026-12-03T09:30:00Z', true),
    ('ram-4', 'ucc', 52250, 'Limited Stock', 'Lifetime', '2026-12-01T09:30:00Z', true),
    ('ram-4', 'ultratech', 49450, 'In Stock', 'Lifetime', '2026-11-28T09:30:00Z', false),
    ('ssd-1', 'ryans', 3800, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('ssd-1', 'techland', 3700, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('ssd-1', 'ucc', 4200, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('ssd-1', 'startech', 5400, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('ssd-1', 'ryans', 6800, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('ssd-1', 'techland', 7500, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('ssd-1', 'ucc', 7200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('ssd-1', 'startech', 6900, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('ssd-1', 'startech', 6900, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('ssd-1', 'ryans', 7000, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('ssd-1', 'techland', 7050, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('ssd-1', 'ucc', 6700, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('ssd-1', 'ultratech', 6800, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('ssd-2', 'techland', 8800, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('ssd-2', 'ucc', 8500, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('ssd-2', 'startech', 9800, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('ssd-2', 'ryans', 12500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('ssd-2', 'techland', 15500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('ssd-2', 'ucc', 17000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('ssd-2', 'startech', 16200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('ssd-2', 'ryans', 15800, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('ssd-2', 'startech', 16100, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('ssd-2', 'ryans', 16200, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('ssd-2', 'techland', 15350, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('ssd-2', 'ucc', 15550, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('ssd-2', 'ultratech', 15800, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('ssd-3', 'ucc', 17500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('ssd-3', 'startech', 17000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('ssd-3', 'ryans', 19500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('ssd-3', 'techland', 25000, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('ssd-3', 'ucc', 32000, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('ssd-3', 'startech', 36000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('ssd-3', 'ryans', 35000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('ssd-3', 'techland', 34500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('ssd-3', 'startech', 35350, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('ssd-3', 'ryans', 33450, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('ssd-3', 'techland', 34000, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('ssd-3', 'ucc', 34500, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('ssd-3', 'ultratech', 35100, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('hdd-1', 'startech', 4300, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('hdd-1', 'ryans', 4400, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('hdd-1', 'techland', 4500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('hdd-1', 'ucc', 4700, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('hdd-1', 'startech', 4900, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('hdd-1', 'ryans', 5100, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('hdd-1', 'techland', 5200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('hdd-1', 'ucc', 5200, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('hdd-1', 'startech', 5050, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('hdd-1', 'ryans', 5100, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('hdd-1', 'techland', 5200, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('hdd-1', 'ucc', 5300, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('hdd-1', 'ultratech', 5350, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('hdd-2', 'ryans', 6200, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('hdd-2', 'techland', 6300, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('hdd-2', 'ucc', 6500, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('hdd-2', 'startech', 6800, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('hdd-2', 'ryans', 7100, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('hdd-2', 'techland', 7300, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('hdd-2', 'ucc', 7400, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('hdd-2', 'startech', 7500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('hdd-2', 'startech', 7400, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('hdd-2', 'ryans', 7500, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('hdd-2', 'techland', 7650, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('hdd-2', 'ucc', 7700, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('hdd-2', 'ultratech', 7300, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('hdd-3', 'techland', 11500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('hdd-3', 'ucc', 11800, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('hdd-3', 'startech', 12200, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('hdd-3', 'ryans', 12800, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('hdd-3', 'techland', 13500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('hdd-3', 'ucc', 14000, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('hdd-3', 'startech', 14200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('hdd-3', 'ryans', 14500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('hdd-3', 'startech', 14500, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('hdd-3', 'ryans', 14750, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('hdd-3', 'techland', 14850, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('hdd-3', 'ucc', 14050, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('hdd-3', 'ultratech', 14300, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('mb-1', 'ucc', 8200, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mb-1', 'startech', 8000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mb-1', 'ryans', 8100, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mb-1', 'techland', 8400, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mb-1', 'ucc', 8600, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mb-1', 'startech', 8800, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mb-1', 'ryans', 8900, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mb-1', 'techland', 8900, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mb-1', 'startech', 9050, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mb-1', 'ryans', 9100, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mb-1', 'techland', 8650, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mb-1', 'ucc', 8750, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mb-1', 'ultratech', 8900, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('mb-2', 'startech', 15800, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mb-2', 'ryans', 15200, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mb-2', 'techland', 15000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mb-2', 'ucc', 15200, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mb-2', 'startech', 15500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mb-2', 'ryans', 15400, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mb-2', 'techland', 15200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mb-2', 'ucc', 15000, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mb-2', 'startech', 15350, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mb-2', 'ryans', 14550, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mb-2', 'techland', 14800, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mb-2', 'ucc', 15000, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mb-2', 'ultratech', 15250, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('mb-3', 'ryans', 18500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mb-3', 'techland', 17500, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mb-3', 'ucc', 16800, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mb-3', 'startech', 16200, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mb-3', 'ryans', 15800, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mb-3', 'techland', 15200, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mb-3', 'ucc', 14800, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mb-3', 'startech', 14400, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mb-3', 'startech', 13950, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mb-3', 'ryans', 14200, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mb-3', 'techland', 14400, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mb-3', 'ucc', 14650, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mb-3', 'ultratech', 14750, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('mb-4', 'techland', 54000, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mb-4', 'ucc', 52000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mb-4', 'startech', 50000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mb-4', 'ryans', 49000, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mb-4', 'techland', 48500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mb-4', 'ucc', 47500, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mb-4', 'startech', 46500, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mb-4', 'ryans', 45500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mb-4', 'startech', 44800, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mb-4', 'ryans', 45500, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mb-4', 'techland', 46300, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mb-4', 'ucc', 46650, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mb-4', 'ultratech', 44150, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('psu-1', 'ucc', 4400, 'In Stock', '5 Years', '2025-02-15T10:00:00Z', true),
    ('psu-1', 'startech', 4300, 'In Stock', '5 Years', '2025-05-15T10:00:00Z', true),
    ('psu-1', 'ryans', 4300, 'In Stock', '5 Years', '2025-08-15T10:00:00Z', true),
    ('psu-1', 'techland', 4400, 'In Stock', '5 Years', '2025-11-15T10:00:00Z', true),
    ('psu-1', 'ucc', 4500, 'In Stock', '5 Years', '2026-02-15T10:00:00Z', true),
    ('psu-1', 'startech', 4600, 'In Stock', '5 Years', '2026-05-15T10:00:00Z', true),
    ('psu-1', 'ryans', 4700, 'In Stock', '5 Years', '2026-08-15T10:00:00Z', true),
    ('psu-1', 'techland', 4800, 'In Stock', '5 Years', '2026-11-15T10:00:00Z', true),
    ('psu-1', 'startech', 4800, 'In Stock', '5 Years', '2026-12-05T09:30:00Z', true),
    ('psu-1', 'ryans', 4900, 'In Stock', '5 Years', '2026-12-04T09:30:00Z', true),
    ('psu-1', 'techland', 4900, 'In Stock', '5 Years', '2026-12-03T09:30:00Z', true),
    ('psu-1', 'ucc', 4650, 'Limited Stock', '5 Years', '2026-12-01T09:30:00Z', true),
    ('psu-1', 'ultratech', 4750, 'In Stock', '5 Years', '2026-11-28T09:30:00Z', false),
    ('psu-2', 'startech', 6500, 'In Stock', '5 Years', '2025-02-15T10:00:00Z', true),
    ('psu-2', 'ryans', 6400, 'In Stock', '5 Years', '2025-05-15T10:00:00Z', true),
    ('psu-2', 'techland', 6400, 'In Stock', '5 Years', '2025-08-15T10:00:00Z', true),
    ('psu-2', 'ucc', 6600, 'In Stock', '5 Years', '2025-11-15T10:00:00Z', true),
    ('psu-2', 'startech', 6800, 'In Stock', '5 Years', '2026-02-15T10:00:00Z', true),
    ('psu-2', 'ryans', 6900, 'In Stock', '5 Years', '2026-05-15T10:00:00Z', true),
    ('psu-2', 'techland', 7000, 'In Stock', '5 Years', '2026-08-15T10:00:00Z', true),
    ('psu-2', 'ucc', 7000, 'In Stock', '5 Years', '2026-11-15T10:00:00Z', true),
    ('psu-2', 'startech', 7150, 'In Stock', '5 Years', '2026-12-05T09:30:00Z', true),
    ('psu-2', 'ryans', 7150, 'In Stock', '5 Years', '2026-12-04T09:30:00Z', true),
    ('psu-2', 'techland', 6800, 'In Stock', '5 Years', '2026-12-03T09:30:00Z', true),
    ('psu-2', 'ucc', 6900, 'Limited Stock', '5 Years', '2026-12-01T09:30:00Z', true),
    ('psu-2', 'ultratech', 7000, 'In Stock', '5 Years', '2026-11-28T09:30:00Z', false),
    ('psu-3', 'ryans', 16500, 'In Stock', '5 Years', '2025-02-15T10:00:00Z', true),
    ('psu-3', 'techland', 16200, 'In Stock', '5 Years', '2025-05-15T10:00:00Z', true),
    ('psu-3', 'ucc', 16500, 'In Stock', '5 Years', '2025-08-15T10:00:00Z', true),
    ('psu-3', 'startech', 17000, 'In Stock', '5 Years', '2025-11-15T10:00:00Z', true),
    ('psu-3', 'ryans', 17500, 'In Stock', '5 Years', '2026-02-15T10:00:00Z', true),
    ('psu-3', 'techland', 17800, 'In Stock', '5 Years', '2026-05-15T10:00:00Z', true),
    ('psu-3', 'ucc', 18000, 'In Stock', '5 Years', '2026-08-15T10:00:00Z', true),
    ('psu-3', 'startech', 18200, 'In Stock', '5 Years', '2026-11-15T10:00:00Z', true),
    ('psu-3', 'startech', 18650, 'In Stock', '5 Years', '2026-12-05T09:30:00Z', true),
    ('psu-3', 'ryans', 17650, 'In Stock', '5 Years', '2026-12-04T09:30:00Z', true),
    ('psu-3', 'techland', 17950, 'In Stock', '5 Years', '2026-12-03T09:30:00Z', true),
    ('psu-3', 'ucc', 18200, 'Limited Stock', '5 Years', '2026-12-01T09:30:00Z', true),
    ('psu-3', 'ultratech', 18550, 'In Stock', '5 Years', '2026-11-28T09:30:00Z', false),
    ('mon-1', 'techland', 11500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mon-1', 'ucc', 11200, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mon-1', 'startech', 10800, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mon-1', 'ryans', 10600, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mon-1', 'techland', 10500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mon-1', 'ucc', 10400, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mon-1', 'startech', 10200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mon-1', 'ryans', 10000, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mon-1', 'startech', 9700, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mon-1', 'ryans', 9850, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mon-1', 'techland', 10000, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mon-1', 'ucc', 10200, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mon-1', 'ultratech', 10250, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('mon-2', 'ucc', 21500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mon-2', 'startech', 20500, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mon-2', 'ryans', 19200, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mon-2', 'techland', 18500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mon-2', 'ucc', 17500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mon-2', 'startech', 16800, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mon-2', 'ryans', 16200, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mon-2', 'techland', 15700, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mon-2', 'startech', 15450, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mon-2', 'ryans', 15700, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mon-2', 'techland', 16000, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mon-2', 'ucc', 16100, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mon-2', 'ultratech', 15250, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('mon-3', 'startech', 36500, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mon-3', 'ryans', 35000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mon-3', 'techland', 33000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mon-3', 'ucc', 31500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mon-3', 'startech', 30500, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mon-3', 'ryans', 29500, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mon-3', 'techland', 29000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mon-3', 'ucc', 28500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mon-3', 'startech', 28500, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mon-3', 'ryans', 29000, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mon-3', 'techland', 29200, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mon-3', 'ucc', 27650, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mon-3', 'ultratech', 28050, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('mon-4', 'ryans', 68000, 'In Stock', '3 Years', '2025-02-15T10:00:00Z', true),
    ('mon-4', 'techland', 67000, 'In Stock', '3 Years', '2025-05-15T10:00:00Z', true),
    ('mon-4', 'ucc', 66000, 'In Stock', '3 Years', '2025-08-15T10:00:00Z', true),
    ('mon-4', 'startech', 65500, 'In Stock', '3 Years', '2025-11-15T10:00:00Z', true),
    ('mon-4', 'ryans', 65000, 'In Stock', '3 Years', '2026-02-15T10:00:00Z', true),
    ('mon-4', 'techland', 64500, 'In Stock', '3 Years', '2026-05-15T10:00:00Z', true),
    ('mon-4', 'ucc', 64000, 'In Stock', '3 Years', '2026-08-15T10:00:00Z', true),
    ('mon-4', 'startech', 63500, 'In Stock', '3 Years', '2026-11-15T10:00:00Z', true),
    ('mon-4', 'startech', 64650, 'In Stock', '3 Years', '2026-12-05T09:30:00Z', true),
    ('mon-4', 'ryans', 65100, 'In Stock', '3 Years', '2026-12-04T09:30:00Z', true),
    ('mon-4', 'techland', 61600, 'In Stock', '3 Years', '2026-12-03T09:30:00Z', true),
    ('mon-4', 'ucc', 62550, 'Limited Stock', '3 Years', '2026-12-01T09:30:00Z', true),
    ('mon-4', 'ultratech', 63500, 'In Stock', '3 Years', '2026-11-28T09:30:00Z', false),
    ('case-1', 'techland', 1450, 'In Stock', 'No Warranty', '2025-02-15T10:00:00Z', true),
    ('case-1', 'ucc', 1450, 'In Stock', 'No Warranty', '2025-05-15T10:00:00Z', true),
    ('case-1', 'startech', 1500, 'In Stock', 'No Warranty', '2025-08-15T10:00:00Z', true),
    ('case-1', 'ryans', 1500, 'In Stock', 'No Warranty', '2025-11-15T10:00:00Z', true),
    ('case-1', 'techland', 1500, 'In Stock', 'No Warranty', '2026-02-15T10:00:00Z', true),
    ('case-1', 'ucc', 1500, 'In Stock', 'No Warranty', '2026-05-15T10:00:00Z', true),
    ('case-1', 'startech', 1550, 'In Stock', 'No Warranty', '2026-08-15T10:00:00Z', true),
    ('case-1', 'ryans', 1550, 'In Stock', 'No Warranty', '2026-11-15T10:00:00Z', true),
    ('case-1', 'startech', 1600, 'In Stock', 'No Warranty', '2026-12-05T09:30:00Z', true),
    ('case-1', 'ryans', 1500, 'In Stock', 'No Warranty', '2026-12-04T09:30:00Z', true),
    ('case-1', 'techland', 1550, 'In Stock', 'No Warranty', '2026-12-03T09:30:00Z', true),
    ('case-1', 'ucc', 1550, 'Limited Stock', 'No Warranty', '2026-12-01T09:30:00Z', true),
    ('case-1', 'ultratech', 1600, 'In Stock', 'No Warranty', '2026-11-28T09:30:00Z', false),
    ('case-2', 'ucc', 3800, 'In Stock', 'No Warranty', '2025-02-15T10:00:00Z', true),
    ('case-2', 'startech', 3700, 'In Stock', 'No Warranty', '2025-05-15T10:00:00Z', true),
    ('case-2', 'ryans', 3600, 'In Stock', 'No Warranty', '2025-08-15T10:00:00Z', true),
    ('case-2', 'techland', 3500, 'In Stock', 'No Warranty', '2025-11-15T10:00:00Z', true),
    ('case-2', 'ucc', 3500, 'In Stock', 'No Warranty', '2026-02-15T10:00:00Z', true),
    ('case-2', 'startech', 3400, 'In Stock', 'No Warranty', '2026-05-15T10:00:00Z', true),
    ('case-2', 'ryans', 3350, 'In Stock', 'No Warranty', '2026-08-15T10:00:00Z', true),
    ('case-2', 'techland', 3300, 'In Stock', 'No Warranty', '2026-11-15T10:00:00Z', true),
    ('case-2', 'startech', 3200, 'In Stock', 'No Warranty', '2026-12-05T09:30:00Z', true),
    ('case-2', 'ryans', 3250, 'In Stock', 'No Warranty', '2026-12-04T09:30:00Z', true),
    ('case-2', 'techland', 3300, 'In Stock', 'No Warranty', '2026-12-03T09:30:00Z', true),
    ('case-2', 'ucc', 3350, 'Limited Stock', 'No Warranty', '2026-12-01T09:30:00Z', true),
    ('case-2', 'ultratech', 3400, 'In Stock', 'No Warranty', '2026-11-28T09:30:00Z', false),
    ('case-3', 'startech', 13500, 'In Stock', 'No Warranty', '2025-02-15T10:00:00Z', true),
    ('case-3', 'ryans', 13800, 'In Stock', 'No Warranty', '2025-05-15T10:00:00Z', true),
    ('case-3', 'techland', 14000, 'In Stock', 'No Warranty', '2025-08-15T10:00:00Z', true),
    ('case-3', 'ucc', 14200, 'In Stock', 'No Warranty', '2025-11-15T10:00:00Z', true),
    ('case-3', 'startech', 14500, 'In Stock', 'No Warranty', '2026-02-15T10:00:00Z', true),
    ('case-3', 'ryans', 14500, 'In Stock', 'No Warranty', '2026-05-15T10:00:00Z', true),
    ('case-3', 'techland', 14800, 'In Stock', 'No Warranty', '2026-08-15T10:00:00Z', true),
    ('case-3', 'ucc', 14800, 'In Stock', 'No Warranty', '2026-11-15T10:00:00Z', true),
    ('case-3', 'startech', 14600, 'In Stock', 'No Warranty', '2026-12-05T09:30:00Z', true),
    ('case-3', 'ryans', 14800, 'In Stock', 'No Warranty', '2026-12-04T09:30:00Z', true),
    ('case-3', 'techland', 15050, 'In Stock', 'No Warranty', '2026-12-03T09:30:00Z', true),
    ('case-3', 'ucc', 15150, 'Limited Stock', 'No Warranty', '2026-12-01T09:30:00Z', true),
    ('case-3', 'ultratech', 14350, 'In Stock', 'No Warranty', '2026-11-28T09:30:00Z', false)
) as v(product_slug, shop_slug, price, stock_status, warranty, reported_at, verified)
join public.products p on p.slug = v.product_slug
join public.shops s on s.slug = v.shop_slug
where not exists (
  select 1 from public.price_reports pr
  where pr.product_id = p.id
    and pr.shop_id = s.id
    and pr.reported_at = v.reported_at::timestamptz
    and pr.price = v.price
);

-- 5. Approved deals: lowest current shop offer vs. average of current offers (8)
insert into public.deals
  (product_id, shop_id, reported_price, reference_average, discount_pct, savings_bdt, status, verified, notes, reviewed_at)
select p.id, s.id, v.price, v.avg, v.pct, v.savings, 'approved', v.verified,
       'Lowest current offer vs. average of tracked shops', now()
from (
  values
    ('case-1', 'ryans', 1500, 1560, 3.8, 60, true),
    ('ram-1', 'techland', 5800, 5990, 3.2, 190, true),
    ('mb-3', 'startech', 13950, 14390, 3.1, 440, true),
    ('psu-1', 'ucc', 4650, 4800, 3.1, 150, true),
    ('cpu-5', 'ryans', 13100, 13500, 3, 400, true),
    ('gpu-1', 'techland', 34900, 35980, 3, 1080, true),
    ('gpu-2', 'ryans', 38300, 39480, 3, 1180, true),
    ('gpu-3', 'startech', 43550, 44880, 3, 1330, true)
) as v(product_slug, shop_slug, price, avg, pct, savings, verified)
join public.products p on p.slug = v.product_slug
join public.shops s on s.slug = v.shop_slug
where not exists (
  select 1 from public.deals d
  where d.product_id = p.id and d.shop_id = s.id and d.reported_price = v.price
);

notify pgrst, 'reload schema';
