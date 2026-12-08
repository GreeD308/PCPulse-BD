/**
 * Supabase/PostgREST caps responses (default 1000 rows). This helper pages through
 * a query with `.range()` so aggregates are computed from every matching row.
 *
 * @param {() => any} buildQuery factory returning a fresh, ordered query builder
 * @param {number} pageSize
 * @param {number} maxRows safety cap
 */
export async function fetchAllRows(buildQuery, pageSize = 1000, maxRows = 20000) {
  const rows = []
  for (let from = 0; from < maxRows; from += pageSize) {
    const query = buildQuery()
    const { data, error } =
      typeof query.range === 'function' ? await query.range(from, from + pageSize - 1) : await query
    if (error) return { data: rows, error }
    const batch = data ?? []
    rows.push(...batch)
    if (batch.length < pageSize || typeof query.range !== 'function') break
  }
  return { data: rows, error: null }
}

/**
 * Exact row count without downloading rows.
 */
export async function countRows(buildQuery) {
  const { count, error } = await buildQuery()
  return { count: count ?? 0, error }
}
