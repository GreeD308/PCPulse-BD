import { useState, useEffect, useCallback } from 'react'
import { fetchCatalogData } from '../services/catalogService'

/**
 * useCatalogData – fetches active products, shops, and approved reports
 * from Supabase when configured, or falls back to local demo catalog.
 */
export function useCatalogData() {
  const [products, setProducts] = useState([])
  const [shops, setShops] = useState([])
  const [isDemo, setIsDemo] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    const res = await fetchCatalogData()
    setProducts(res.products)
    setShops(res.shops)
    setIsDemo(res.isDemo)
    setError(res.error)
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    fetchCatalogData().then(res => {
      if (!active) return
      setProducts(res.products)
      setShops(res.shops)
      setIsDemo(res.isDemo)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return { products, shops, isDemo, loading, error, reload }
}

/**
 * useLocalStorage – syncs state with localStorage.
 * @template T
 * @param {string} key
 * @param {T} defaultValue
 * @returns {[T, (value: T) => void]}
 */
export function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key)
      return stored !== null ? JSON.parse(stored) : defaultValue
    } catch {
      return defaultValue
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // quota exceeded or private mode
    }
  }, [key, value])

  return [value, setValue]
}

/**
 * useDebounce – debounces a value by `delay` ms.
 * @template T
 * @param {T} value
 * @param {number} delay
 * @returns {T}
 */
export function useDebounce(value, delay = 400) {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])

  return debounced
}
