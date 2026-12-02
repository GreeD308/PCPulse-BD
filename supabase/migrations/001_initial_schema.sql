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
