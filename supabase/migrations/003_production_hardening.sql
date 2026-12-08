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
