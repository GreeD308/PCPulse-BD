# PCPulse BD — Supabase & Vercel Production Setup Guide

PCPulse BD connects directly to **Supabase** for live catalog data, append-only price history, authentication, evidence image uploads, price alerts, deals management, and role-based Admin Panel access.

## 1. Environment Variables (Local & Vercel)

1. Copy `.env.example` to `.env.local` for local development:
   ```bash
   cp .env.example .env.local
   ```
2. Set your Supabase **Project URL** (`VITE_SUPABASE_URL`) and **Public Anon / Publishable Key** (`VITE_SUPABASE_ANON_KEY`) from **Supabase Dashboard → Project Settings → API**.
3. On **Vercel**, add the exact same two environment variables under **Project Settings → Environment Variables** (`Production`, `Preview`, and `Development`), then trigger a fresh deployment.
   > **Security Warning:** Never place `service_role` keys or database passwords in `.env.local`, Vercel client variables, or any `VITE_*` key.

## 2. Run Database Migrations & Storage Setup

1. Open the **SQL Editor** in your Supabase dashboard.
2. Execute these SQL scripts in order:
   1. [`migrations/001_initial_schema.sql`](./migrations/001_initial_schema.sql)
   2. [`migrations/002_admin_panel.sql`](./migrations/002_admin_panel.sql)
   3. [`migrations/003_production_hardening.sql`](./migrations/003_production_hardening.sql)
   4. [`migrations/004_integrity_and_audit.sql`](./migrations/004_integrity_and_audit.sql) — categories become a foreign key (admin-created categories work), product deletes can no longer wipe price history, audit log becomes append-only
   This creates and hardens:
   - Tables: `profiles`, `shops`, `categories`, `products`, `price_reports`, `deals`, `price_alerts`, `admin_audit_logs`, `app_settings`
   - Constraints & Triggers:
     - `handle_new_user()` creates `profiles` rows with `role = 'user'` (never trusts client metadata)
     - `prevent_profile_role_escalation()` blocks client-side role self-promotion
     - `enforce_price_report_rules()` forces standard user inserts to `status = 'pending'`, `verified = false`, and blocks non-admins from changing moderation status
   - Row Level Security (RLS) policies via `public.is_admin()` (allowing admins to insert direct approved/verified records, moderate submissions, manage catalog/shops/deals, and view audit logs)
   - Private Storage bucket `price-evidence` (5 MB max; `image/jpeg`, `image/png`, `image/webp`) with folder-scoped policies
3. Run [`seed.sql`](./seed.sql) in the **SQL Editor** to populate categories, 6 Bangladeshi retailers, 37 PC components, ~480 approved historical price records (Q1 2025 – Dec 2026, from the BD market benchmark dataset) and 8 approved deals. It is safe to re-run — existing rows are skipped.

## 2b. Live end-to-end test

With `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `SUPABASE_SECRET_KEY` in `.env.local`:

```bash
npm run test:live
```

It creates throwaway confirmed accounts, checks registration/role security, submissions, admin product/price management, moderation and audit logging, then deletes everything it created. `SUPABASE_SECRET_KEY` has no `VITE_` prefix, so it is never bundled into the website — never add it to Vercel.

## 3. Configure Supabase Auth URLs (Required for Vercel & Password Recovery)

In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL**: `https://<your-vercel-domain>.vercel.app`
- **Redirect URLs**:
  - `https://<your-vercel-domain>.vercel.app/**`
  - `http://localhost:5173/**`

This ensures email confirmation links and **Reset Password** recovery links redirect cleanly back to `/auth` on Vercel and localhost.

## 4. Promote an Administrator Account

Every account created through Sign Up automatically receives `role = 'user'`. To promote your presenter/admin account, run the following directly in the **Supabase SQL Editor**:

```sql
update public.profiles
set role = 'admin'
where email = 'your-admin-email@example.com';
```

Administrators can sign in via either:
- `/auth` → **Admin Login** tab, or
- `/admin/login` → Dedicated Admin Portal

## 5. Security Architecture Summary

- **Public access (`anon`)**: Can read active `products`, `categories`, `shops`, `price_reports` where `status = 'approved'`, and active approved `deals`.
- **Authenticated users**: Can submit `price_reports` (`pending`, `verified = false`), upload evidence images into `price-evidence/<their-uid>/`, edit their own `pending` reports, delete their own `pending` or `rejected` reports, manage their own `price_alerts`, and edit their own `full_name` in `/profile`.
- **Administrators (`public.is_admin()`)**: Verified via `profiles.role = 'admin'` inside PostgreSQL RLS policies; authorized to manage products, categories, shops, append price records, edit/delete history with audit logs, moderate user submissions, manage deals, and manage user roles.
