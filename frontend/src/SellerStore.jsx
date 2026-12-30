import { useEffect, useState } from 'react'
import {
  Store,
  Globe,
  Building2,
  CalendarDays,
  Hash,
  Save,
  RefreshCw,
} from 'lucide-react'

import './SellerStore.css'

function SellerStore({ token, onStoreChange }) {
  const [store, setStore] = useState(null)
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    const loadStore = async () => {
      try {
        setLoading(true)
        setError('')
        setSuccess('')

        const response = await fetch('/api/seller/store', {
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        const data = await response.json()

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || 'Failed to load store'
          )
        }

        if (!controller.signal.aborted) {
          setStore(data.store)
          setName(data.store.name)
        }

      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadStore()

    return () => controller.abort()
  }, [token, refreshKey])

  const saveStore = async event => {
    event.preventDefault()

    if (saving || !store) return

    const storeName = name.trim()

    if (!storeName || storeName.length > 120) {
      setError('Please enter a valid store name')
      return
    }

    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const response = await fetch('/api/seller/store', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: storeName
        })
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Failed to update store'
        )
      }

      setStore(data.store)
      setName(data.store.name)
      setSuccess('Store information updated successfully.')
      onStoreChange?.(data.store)

    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const formatDate = value => {
    if (!value) return '—'

    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(value))
  }

  const changed = store && name.trim() !== store.name

  return (
    <section className="seller-settings">

      <div className="seller-settings-heading">
        <div>
          <span className="seller-access-kicker">
            YOUR BUSINESS
          </span>

          <h2>
            Store <em>settings.</em>
          </h2>

          <p>
            Manage your storefront information.
          </p>
        </div>

        <button
          type="button"
          className="seller-settings-secondary"
          onClick={() => setRefreshKey(key => key + 1)}
          disabled={loading || saving}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="seller-alert error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="seller-settings-success" role="status">
          {success}
        </div>
      )}

      {loading ? (
        <div className="seller-settings-loading">
          <RefreshCw className="spin" size={28} />

          <p>Loading your store information...</p>
        </div>
      ) : store ? (
        <>
          <div className="seller-settings-overview">

            <div className="seller-settings-icon">
              <Store size={30} />
            </div>

            <div>
              <span>YOUR STOREFRONT</span>

              <h3>{store.name}</h3>

              <p>Store #{store.id}</p>
            </div>

          </div>

          <div className="seller-settings-layout">

            <form
              className="seller-settings-card"
              onSubmit={saveStore}
            >

              <h3>General information.</h3>

              <label className="seller-settings-field">
                STORE NAME

                <input
                  value={name}
                  onChange={event => setName(event.target.value)}
                  maxLength={120}
                  required
                  disabled={saving}
                  placeholder="Enter your store name"
                />

                <small>{name.length}/120 characters</small>
              </label>

              <label className="seller-settings-field">
                STORE SLUG

                <input
                  value={store.slug}
                  readOnly
                />
              </label>

              <label className="seller-settings-field">
                STORE CURRENCY

                <input
                  value={store.currency}
                  readOnly
                />
              </label>

              <div className="seller-settings-actions">

                <button
                  type="button"
                  className="seller-settings-secondary"
                  onClick={() => {
                    setName(store.name)
                    setError('')
                    setSuccess('')
                  }}
                  disabled={saving || !changed}
                >
                  Reset
                </button>

                <button
                  type="submit"
                  className="seller-settings-primary"
                  disabled={
                    saving ||
                    !changed ||
                    !name.trim()
                  }
                >
                  {saving
                    ? <RefreshCw size={17} className="spin" />
                    : <Save size={17} />
                  }

                  {saving ? 'SAVING...' : 'SAVE CHANGES'}
                </button>

              </div>

            </form>

            <aside className="seller-settings-card">

              <h3>Store details.</h3>

              <div className="seller-settings-detail">
                <Hash size={20} />

                <div>
                  <span>Store ID</span>
                  <strong>#{store.id}</strong>
                </div>
              </div>

              <div className="seller-settings-detail">
                <Building2 size={20} />

                <div>
                  <span>Tenant ID</span>
                  <strong>#{store.tenant_id}</strong>
                </div>
              </div>

              <div className="seller-settings-detail">
                <Globe size={20} />

                <div>
                  <span>Currency</span>
                  <strong>{store.currency}</strong>
                </div>
              </div>

              <div className="seller-settings-detail">
                <CalendarDays size={20} />

                <div>
                  <span>Created on</span>
                  <strong>
                    {formatDate(store.created_at)}
                  </strong>
                </div>
              </div>

            </aside>

          </div>
        </>
      ) : (
        <div className="seller-settings-loading">
          <Store size={38} />

          <p>Store information is unavailable.</p>

          <button
            className="seller-settings-secondary"
            onClick={() => setRefreshKey(key => key + 1)}
          >
            Try again
          </button>
        </div>
      )}

    </section>
  )
}

export default SellerStore