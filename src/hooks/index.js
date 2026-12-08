import { useState, useEffect, useCallback } from 'react'
import { fetchCatalogData } from '../services/catalogService'

/**
 * useCatalogData – fetches active products, categories, shops, and approved deals
 * directly from Supabase.
 */
export function useCatalogData() {
  const [products, setProducts] = useState([])
  const [shops, setShops] = useState([])
  const [categories, setCategories] = useState([])
  const [deals, setDeals] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    const res = await fetchCatalogData()
    setProducts(res.products)
    setShops(res.shops)
    setCategories(res.categories ?? [])
    setDeals(res.deals ?? [])
    setError(res.error)
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    fetchCatalogData().then(res => {
      if (!active) return
      setProducts(res.products)
      setShops(res.shops)
      setCategories(res.categories ?? [])
      setDeals(res.deals ?? [])
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return { products, shops, categories, deals, loading, error, reload }
}

/**
 * useDebounce – debounces a value by `delay` ms.
 */
export function useDebounce(value, delay = 400) {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])

  return debounced
}
