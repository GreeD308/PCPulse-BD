/**
 * Live end-to-end checks against the real Supabase project.
 *
 *   node scripts/live-e2e.mjs
 *
 * Reads .env.local. Uses the PUBLISHABLE key for every permission check (exactly what
 * the browser does). The SECRET key (never bundled) is used only to create pre-confirmed
 * throwaway test accounts, promote the test admin, and clean everything up afterwards.
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { fetchCatalogData, fetchHistoricalObservations } from '../src/services/catalogService.js'
import { fetchDashboardOverview } from '../src/services/dashboardService.js'
import { submitPriceReport } from '../src/services/priceReportService.js'
import { createPriceAlert, deletePriceAlert } from '../src/services/priceAlertService.js'
import {
  getAdminDashboardOverview,
  upsertAdminProduct,
  deleteAdminProduct,
  createAdminPriceRecord,
  listPriceHistory,
  moderateSubmission,
  listUserSubmissions,
  listAdminUsers,
  getAiCollectorConfig,
  saveAiCollectorConfig,
} from '../src/services/adminPanelService.js'
import { DEFAULT_AI_COLLECTOR_CONFIG } from '../src/utils/aiCollectorDemo.js'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter(l => /^[A-Z_]+=/.test(l))
    .map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])
)
const URL_ = env.VITE_SUPABASE_URL
const PUB = env.VITE_SUPABASE_ANON_KEY
const SECRET = env.SUPABASE_SECRET_KEY
if (!URL_ || URL_.includes('YOUR-PROJECT-REF')) {
  console.error('Set VITE_SUPABASE_URL in .env.local first.')
  process.exit(2)
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const anon = createClient(URL_, PUB, opts)
const service = SECRET ? createClient(URL_, SECRET, opts) : null

let pass = 0
let fail = 0
const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  if (ok) pass++
  else fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

const stamp = Date.now()
const userEmail = `pcpulse.e2e.user.${stamp}@mailinator.com`
const adminEmail = `pcpulse.e2e.admin.${stamp}@mailinator.com`
const password = `E2e!${stamp}xyz`
const cleanup = { users: [], productIds: [], reportIds: [] }

async function signedInClient(email) {
  const c = createClient(URL_, PUB, opts)
  const { data, error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`sign-in ${email}: ${error.message}`)
  return { client: c, user: data.user }
}

try {
  // ── 1. Public connection & schema ────────────────────────────────────────
  const catalog = await fetchCatalogData(anon)
  check('Public catalog loads from Supabase', !catalog.error, catalog.error ?? `${catalog.products.length} products, ${catalog.shops.length} shops, ${catalog.reports.length} approved reports, ${catalog.deals.length} deals`)
  for (const t of ['profiles', 'categories', 'deals', 'admin_audit_logs', 'app_settings', 'price_alerts']) {
    const { error } = await (service ?? anon).from(t).select('*').limit(1)
    check(`Table public.${t} exists`, !error, error?.message ?? '')
  }
  const dash = await fetchDashboardOverview(anon)
  check('Dashboard overview computes', !dash.error, dash.error ?? dash.summaryStats.map(s => `${s.title}=${s.value}`).join(', '))

  const priced = catalog.products.find(p => (p.shopPrices?.length ?? 0) > 0)
  if (priced) {
    const hist = await fetchHistoricalObservations(priced.id, anon)
    check('Price history loads for a product', !hist.error && hist.records.length > 0, `${priced.name}: ${hist.records.length} records`)
  } else {
    check('At least one product has approved prices (run seed.sql)', false)
  }

  // Anonymous users must not write
  {
    const { error } = await anon.from('products').insert({ slug: `anon-${stamp}`, name: 'x', brand: 'x', model: 'x', category: 'CPU' })
    check('Anonymous visitor cannot insert products', Boolean(error), error?.message ?? 'INSERT SUCCEEDED (bad)')
  }

  if (!service) throw new Error('SUPABASE_SECRET_KEY missing — skipping authenticated tests')

  // ── 2. Registration (role must be 'user') ────────────────────────────────
  {
    const pubSignup = await createClient(URL_, PUB, opts).auth.signUp({
      email: `pcpulse.e2e.signup.${stamp}@mailinator.com`,
      password,
      options: { data: { full_name: 'E2E Signup', role: 'admin' } },
    })
    check('Public sign-up API works', !pubSignup.error, pubSignup.error?.message ?? (pubSignup.data.session ? 'session returned (email confirmation OFF)' : 'no session — email confirmation is ON'))
    if (pubSignup.data?.user?.id) {
      cleanup.users.push(pubSignup.data.user.id)
      const { data: prof } = await service.from('profiles').select('role').eq('id', pubSignup.data.user.id).maybeSingle()
      check('Sign-up that requests role=admin still gets role=user', prof?.role === 'user', `role=${prof?.role}`)
    }
  }

  for (const email of [userEmail, adminEmail]) {
    const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: email.split('@')[0] } })
    if (error) throw new Error(`createUser: ${error.message}`)
    cleanup.users.push(data.user.id)
  }
  const { client: userClient, user } = await signedInClient(userEmail)
  check('Registered user can sign in', Boolean(user?.id))
  const { data: userProfile } = await userClient.from('profiles').select('*').eq('id', user.id).single()
  check('Profile auto-created with role=user', userProfile?.role === 'user', `role=${userProfile?.role}`)

  // ── 3. Privilege escalation attempts ─────────────────────────────────────
  {
    const { error } = await userClient.from('profiles').update({ role: 'admin' }).eq('id', user.id)
    const { data: after } = await service.from('profiles').select('role').eq('id', user.id).single()
    check('User cannot promote self to admin', after.role === 'user', error?.message ?? 'no error but role unchanged')
  }
  {
    const { error } = await userClient.from('products').insert({ slug: `u-${stamp}`, name: 'x', brand: 'x', model: 'x', category: 'CPU' })
    check('User cannot insert products', Boolean(error), error?.message ?? 'INSERT SUCCEEDED (bad)')
  }
  {
    const { data, error } = await userClient.from('admin_audit_logs').select('id').limit(1)
    check('User cannot read admin audit logs', Boolean(error) || (data ?? []).length === 0, error?.message ?? `${data?.length} rows visible`)
  }

  // ── 4. User price submission (forced pending/unverified) ─────────────────
  const product = catalog.products[0]
  const shop = catalog.shops[0]
  let submissionId = null
  if (product && shop) {
    const sub = await submitPriceReport({ productId: product.id, shopId: shop.id, price: 12345, reportedAt: new Date().toISOString(), notes: 'E2E test submission' }, null, user.id, userClient)
    check('User can submit a price report', !sub.error, sub.error ?? `status=${sub.data?.status}`)
    submissionId = sub.data?.id
    if (submissionId) cleanup.reportIds.push(submissionId)
    check('Submission stored as pending + unverified', sub.data?.status === 'pending' && sub.data?.verified === false)

    const sneaky = await userClient.from('price_reports').insert({ product_id: product.id, shop_id: shop.id, submitted_by: user.id, price: 999, status: 'approved', verified: true }).select().maybeSingle()
    if (sneaky.data?.id) cleanup.reportIds.push(sneaky.data.id)
    check('User cannot self-approve a submission', Boolean(sneaky.error) || sneaky.data?.status === 'pending', sneaky.error?.message ?? `status=${sneaky.data?.status}`)

    const alert = await createPriceAlert({ productId: product.id, targetPrice: 5000, userId: user.id }, userClient)
    check('User can create a price alert', !alert.error, alert.error ?? '')
    if (alert.data?.id) await deletePriceAlert({ alertId: alert.data.id, userId: user.id }, userClient)
  }

  // ── 5. Admin ─────────────────────────────────────────────────────────────
  const adminId = cleanup.users[cleanup.users.length - 1]
  {
    const { error } = await service.from('profiles').update({ role: 'admin' }).eq('id', adminId)
    check('Test admin promoted via SQL/service role', !error, error?.message ?? '')
  }
  const { client: adminClient, user: adminUser } = await signedInClient(adminEmail)
  const actor = { id: adminUser.id, email: adminEmail }
  const { data: adminProfile } = await adminClient.from('profiles').select('role').eq('id', adminUser.id).single()
  check('Admin login: server-side role is admin', adminProfile?.role === 'admin')

  const overview = await getAdminDashboardOverview(adminClient)
  check('Admin dashboard statistics load', !overview.error, overview.error ?? JSON.stringify(overview.counts))

  const users = await listAdminUsers(adminClient)
  check('Admin can list users', !users.error && users.data.length >= 2, users.error ?? `${users.data.length} users`)

  const created = await upsertAdminProduct({ name: `E2E Test GPU ${stamp}`, brand: 'E2E', model: `T-${stamp}`, category: 'GPU', specs: 'test' }, actor, adminClient)
  check('Admin can add a product', !created.error, created.error ?? created.data?.slug)
  const pid = created.data?.id
  if (pid) cleanup.productIds.push(pid)

  if (pid) {
    const edited = await upsertAdminProduct({ ...created.data, specs: 'edited specs' }, actor, adminClient)
    check('Admin can edit a product', !edited.error && edited.data?.specs === 'edited specs', edited.error ?? '')

    const p1 = await createAdminPriceRecord({ productId: pid, shopId: shop.id, price: 50000, reportedAt: '2026-11-01T10:00:00Z', sourceUrl: 'https://example.com/a', verified: true }, null, actor, adminClient)
    const p2 = await createAdminPriceRecord({ productId: pid, shopId: shop.id, price: 48000, reportedAt: new Date().toISOString(), sourceUrl: 'https://example.com/b', verified: true }, null, actor, adminClient)
    check('Admin can add prices', !p1.error && !p2.error, p1.error ?? p2.error ?? '')
    const hist = await listPriceHistory({ productId: pid }, adminClient)
    check('New price creates a new record; old record preserved', hist.data.length === 2, `${hist.data.length} records: ${hist.data.map(r => r.price).join(', ')}`)

    const { data: logs } = await adminClient.from('admin_audit_logs').select('action').eq('actor_id', adminUser.id)
    check('Admin actions written to audit log', (logs ?? []).length >= 3, (logs ?? []).map(l => l.action).join(', '))

    const pub = await fetchHistoricalObservations(pid, anon)
    check('Public sees new admin price history', pub.records.length === 2)
  }

  if (submissionId) {
    const pending = await listUserSubmissions('pending', adminClient)
    check('Admin sees pending user submission', pending.data.some(r => r.id === submissionId), pending.error ?? '')
    const mod = await moderateSubmission({ reportId: submissionId, decision: 'approved', verified: true }, actor, adminClient)
    check('Admin can approve a submission', !mod.error && mod.data?.status === 'approved', mod.error ?? '')
  }

  if (pid) {
    const del = await deleteAdminProduct(pid, actor, adminClient, 'E2E product')
    check('Deleting product with history archives it (history kept)', !del.error && del.archived === true, del.error ?? JSON.stringify(del))
  }

  {
    const before = await getAiCollectorConfig(DEFAULT_AI_COLLECTOR_CONFIG, service)
    const saved = await saveAiCollectorConfig({ ...before.data, maxPagesPerRun: 61 }, actor, adminClient)
    check('Admin can save AI collector settings', !saved.error, saved.error ?? '')
    const userSave = await saveAiCollectorConfig({ ...before.data, enabled: true }, { id: user.id }, userClient)
    check('Normal user cannot change AI collector settings', Boolean(userSave.error), userSave.error ?? 'SAVE SUCCEEDED (bad)')
    // restore previous value exactly
    if (before.updatedAt) await service.from('app_settings').update({ value: before.data }).eq('key', 'ai_collector_config')
    else await service.from('app_settings').delete().eq('key', 'ai_collector_config')
  }
  {
    const { error } = await adminClient.from('admin_audit_logs').delete().eq('actor_id', adminUser.id)
    const { count } = await service.from('admin_audit_logs').select('id', { count: 'exact', head: true }).eq('actor_id', adminUser.id)
    check('Audit log cannot be deleted by admins (migration 004)', (count ?? 0) > 0, error?.message ?? `${count} rows remain`)
  }
  {
    const { error } = await adminClient.from('products').insert({ slug: `cat-${stamp}`, name: 'x', brand: 'x', model: 'x', category: 'Cooler' }).select().single()
    check('Products accept "Cooler" category (migration 004)', !error, error?.message ?? '')
    await service.from('products').delete().eq('slug', `cat-${stamp}`)
  }
} catch (err) {
  check('Unexpected error', false, err.message)
} finally {
  if (service) {
    if (cleanup.reportIds.length) await service.from('price_reports').delete().in('id', cleanup.reportIds)
    for (const pid of cleanup.productIds) {
      await service.from('deals').delete().eq('product_id', pid)
      await service.from('price_reports').delete().eq('product_id', pid)
      await service.from('products').delete().eq('id', pid)
    }
    for (const uid of cleanup.users) {
      await service.from('price_reports').delete().eq('submitted_by', uid)
      await service.from('admin_audit_logs').delete().eq('actor_id', uid)
      await service.auth.admin.deleteUser(uid)
    }
  }
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exitCode = fail ? 1 : 0
}
