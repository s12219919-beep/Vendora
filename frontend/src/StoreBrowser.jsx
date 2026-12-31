import { useEffect, useRef, useState } from 'react'
import { SlidersHorizontal, Search, X } from 'lucide-react'
import './StoreBrowser.css'

export default function StoreBrowser({ selectedStore, onSelect }) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) return

    const closeOutside = event => {
      if (!wrapperRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', closeOutside)

    return () => {
      document.removeEventListener('pointerdown', closeOutside)
    }
  }, [open])
  const [stores, setStores] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [details, setDetails] = useState(null)
  const [detailError, setDetailError] = useState('')

  const selectedId = selectedStore
    ? String(selectedStore.id)
    : ''

  useEffect(() => {
    const controller = new AbortController()

    setLoading(true)
    setError('')

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams()

        if (query.trim()) {
          params.set('search', query.trim())
        }

        const response = await fetch(`/api/stores?${params}`, {
          signal: controller.signal
        })

        const data = await response.json()

        if (!response.ok || !data.success) {
          throw new Error('Could not load stores')
        }

        if (!controller.signal.aborted) {
          setStores(data.stores || [])
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError('Unable to load stores. Try another search.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }, query.trim() ? 250 : 0)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  useEffect(() => {
    setDetails(null)
    setDetailError('')

    if (!selectedId) return

    const controller = new AbortController()

    async function loadStore() {
      try {
        const response = await fetch(
          `/api/stores/${encodeURIComponent(selectedId)}`,
          { signal: controller.signal }
        )

        const data = await response.json()

        if (!response.ok || !data.success || !data.store) {
          throw new Error('Store not found')
        }

        if (!controller.signal.aborted) {
          setDetails(data.store)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setDetailError('Store information could not be loaded.')
        }
      }
    }

    loadStore()

    return () => controller.abort()
  }, [selectedId])

  const store = details &&
    String(details.id) === selectedId
    ? details
    : selectedStore

  const selectedInResults = stores.some(
    item => String(item.id) === selectedId
  )


  return (
    <div
      className="store-picker"
      ref={wrapperRef}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false)
      }}
    >
      <button
        type="button"
        className={`store-picker-toggle ${selectedId ? 'active' : ''}`}
        aria-label="Browse by store"
        title="Browse by store"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <SlidersHorizontal size={17} />
      </button>

      {open && (
        <div className="store-picker-dropdown">
          <div className="store-picker-heading">
            <strong>Browse by store</strong>

            <button
              type="button"
              aria-label="Close store filter"
              onClick={() => setOpen(false)}
            >
              <X size={16} />
            </button>
          </div>

          <div className="store-picker-search">
            <Search size={15} />

            <input
              type="search"
              id="store-search"
              name="store_search"
              aria-label="Find a store"
              placeholder="Find a store..."
              value={query}
              maxLength={120}
              onChange={event => setQuery(event.target.value)}
            />
          </div>

          <select
            id="store-select"
            name="store_id"
            aria-label="Select a store"
            value={selectedId}
            disabled={loading || Boolean(error)}
            onChange={event => {
              const id = event.target.value

              if (!id) {
                onSelect(null)
                setOpen(false)
                return
              }

              const found = stores.find(
                item => String(item.id) === id
              )

              if (found) {
                onSelect(found)
                setOpen(false)
              }
            }}
          >
            <option value="">
              {loading ? 'Loading...' : 'All stores'}
            </option>

            {selectedStore && !selectedInResults && (
              <option value={selectedId}>
                {selectedStore.name}
              </option>
            )}

            {stores.map(item => (
              <option key={item.id} value={String(item.id)}>
                {item.name}
              </option>
            ))}
          </select>

          {store && (
            <p className="store-picker-current">
              {store.name}
              {store.currency ? ` · ${store.currency}` : ''}
            </p>
          )}

          {(error || detailError) && (
            <p className="store-picker-status" role="alert">
              {error || detailError}
            </p>
          )}

          {!loading && !error && stores.length === 0 && (
            <p className="store-picker-status">
              No matching stores.
            </p>
          )}

          {selectedStore && (
            <button
              type="button"
              className="store-picker-clear"
              onClick={() => {
                setQuery('')
                onSelect(null)
                setOpen(false)
              }}
            >
              Clear store filter
            </button>
          )}
        </div>
      )}
    </div>
  )
}
