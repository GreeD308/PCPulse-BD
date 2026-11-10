# PCPulse BD — Supabase Backend Setup Guide

PCPulse BD supports **Supabase** for live database persistence, authentication, evidence image uploads, price alerts, and admin moderation, while automatically falling back to **Demo Mode** when Supabase environment variables are not configured.

## 1. Create a Supabase Project & Configure Environment Variables

1. Create a project at [supabase.com](https://supabase.com).
2. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
3. Fill in your **Project URL** (`VITE_SUPABASE_URL`) and **Public Anon / Publishable Key** (`VITE_SUPABASE_ANON_KEY`) from **Project Settings → API**.
   > **Security Warning:** Never place `service_role` keys or database passwords in `.env.local` or any `VITE_*` variable.

## 2. Run Database Migrations & Storage Setup

1. Open the **SQL Editor** in your Supabase dashboard.
2. Paste and run [`migrations/001_initial_schema.sql`](./migrations/001_initial_schema.sql).
   This creates:
   - Tables: `profiles`, `shops`, `products`, `price_reports`, `price_alerts`
   - Constraints & Triggers:
     - `handle_new_user()` auto-creates `profiles` rows with `role = 'user'` (never trusts client metadata)
     - `prevent_profile_role_escalation()` blocks client-side `role` updates
     - `enforce_price_report_rules()` forces authenticated user inserts to `status = 'pending'`, `verified = false`, and blocks non-admins from modifying moderation fields
   - Row Level Security (RLS) policies for public approved reads, user-owned submissions/alerts, and admin-only review
   - Private Storage bucket `price-evidence` (5 MB max; `image/jpeg`, `image/png`, `image/webp`) with folder-scoped policies
3. *(Optional for staging/evaluation)* Run [`seed.sql`](./seed.sql) to populate sample retailers, components, and initial demonstration price reports.

## 3. Promote an Administrator Account

By default every new account created through Sign Up receives `role = 'user'`. To grant moderator/admin rights to an account, run the following directly in the **Supabase SQL Editor** (as `postgres`):

```sql
update public.profiles
set role = 'admin'
where email = 'your-admin-email@example.com';
```

Administrators can then access `/admin/reviews` in the application to inspect uploaded evidence images and approve, verify, or reject pending price reports.

## 4. Security Architecture Summary

- **Public access (`anon`)**: Can read active `products`, active `shops`, and `price_reports` where `status = 'approved'`.
- **Authenticated users**: Can submit `price_reports` (`pending`, `verified = false`), upload evidence images into `price-evidence/<their-uid>/`, edit their own `pending` reports, delete their own `pending` or `rejected` reports, and manage their own `price_alerts`.
- **Administrators (`public.is_admin()`)**: Verified via `profiles.role = 'admin'` inside PostgreSQL RLS policies; authorized to review, verify, approve, or reject user submissions.
