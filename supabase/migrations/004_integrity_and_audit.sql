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
