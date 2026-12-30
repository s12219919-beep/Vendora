import { useEffect, useState } from 'react'
import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Store,
  CheckCircle2,
  Ban,
  ChevronLeft,
  ChevronRight,
  X,
  Eye,
  EyeOff
} from 'lucide-react'

import './AdminSellers.css'

const EMPTY_FORM = {
  email: '',
  password: '',
  store_id: ''
}

async function request(token, path, options = {}) {
  const response = await fetch(`/api/admin${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    }
  })

  const data = await response.json()

  if (!response.ok || !data.success) {
    throw new Error(data.message || 'Request failed')
  }

  return data
}

function AdminSellers({ token }) {
  const [sellers, setSellers] = useState([])
  const [stores, setStores] = useState([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({
    total: 0,
    total_pages: 0
  })

  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingStores, setLoadingStores] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [formError, setFormError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_FORM })

  useEffect(() => {
    const controller = new AbortController()

    const loadSellers = async () => {
      try {
        setLoading(true)
        setError('')

        const params = new URLSearchParams({
          search,
          status,
          page: String(page),
          limit: '20'
        })

        const data = await request(
          token,
          `/sellers?${params}`,
          { signal: controller.signal }
        )

        if (!controller.signal.aborted) {
          setSellers(data.sellers)
          setPagination(data.pagination)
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

    const timer = setTimeout(loadSellers, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [token, search, status, page, refreshKey])

  useEffect(() => {
    if (!showForm) return

    const controller = new AbortController()

    const loadStores = async () => {
      try {
        setLoadingStores(true)
        setFormError('')

        const allStores = []
        let currentPage = 1
        let totalPages = 1

        do {
          const data = await request(
            token,
            `/stores?page=${currentPage}&limit=50`,
            { signal: controller.signal }
          )

          allStores.push(...data.stores)

          totalPages = Number(
            data.pagination.total_pages
          )

          currentPage++
        } while (
          currentPage <= totalPages &&
          !controller.signal.aborted
        )

        if (!controller.signal.aborted) {
          setStores(allStores)
        }

      } catch (err) {
        if (!controller.signal.aborted) {
          setFormError(err.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingStores(false)
        }
      }
    }

    loadStores()

    return () => controller.abort()
  }, [token, showForm])

  const openForm = () => {
    setForm({ ...EMPTY_FORM })
    setFormError('')
    setSuccess('')
    setShowPassword(false)
    setShowForm(true)
  }

  const closeForm = () => {
    if (busy) return

    setShowForm(false)
    setForm({ ...EMPTY_FORM })
    setShowPassword(false)
    setFormError('')
  }

  const createSeller = async event => {
    event.preventDefault()

    if (busy || loadingStores) return

    try {
      setBusy(true)
      setFormError('')
      setSuccess('')

      if (form.password.length < 8) {
        throw new Error(
          'Password must contain at least 8 characters'
        )
      }

      await request(token, '/sellers', {
        method: 'POST',
        body: JSON.stringify({
          email: form.email.trim(),
          password: form.password,
          store_id: Number(form.store_id)
        })
      })

      setSuccess('Seller account created successfully.')
      setShowForm(false)
      setShowPassword(false)
      setForm({ ...EMPTY_FORM })
      setSearch('')
      setStatus('all')
      setPage(1)
      setRefreshKey(key => key + 1)

    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const toggleSellerStatus = async seller => {
    if (busy) return

    const active = Number(seller.is_active) === 1
    const nextStatus = active ? 0 : 1

    try {
      setBusy(true)
      setError('')
      setSuccess('')

      const data = await request(
        token,
        `/sellers/${seller.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            is_active: nextStatus
          })
        }
      )

      setSuccess(data.message)
      setPage(1)
      setRefreshKey(key => key + 1)

    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const formatDate = value => {
    if (!value) return '—'

    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date(value))
  }

  return (
    <section className="admin-sellers">

      <div className="admin-sellers-heading">

        <div>
          <span className="admin-sellers-kicker">
            PLATFORM MANAGEMENT
          </span>

          <h2>
            Seller <em>accounts.</em>
          </h2>

          <p>Manage seller access and store assignments.</p>
        </div>

        <div className="admin-sellers-actions">

          <button
            className="admin-sellers-secondary"
            onClick={() => setRefreshKey(key => key + 1)}
            disabled={loading || busy}
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <button
            className="admin-sellers-primary"
            onClick={openForm}
            disabled={busy}
          >
            <UserPlus size={18} />
            Add seller
          </button>

        </div>

      </div>

      {error && (
        <div
          className="admin-sellers-alert error"
          role="alert"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          className="admin-sellers-alert success"
          role="status"
        >
          {success}
        </div>
      )}

      <div className="admin-sellers-total">

        <div className="admin-sellers-total-icon">
          <Users size={27} />
        </div>

        <div>
          <span>MATCHING SELLERS</span>
          <strong>{pagination.total || 0}</strong>
        </div>

      </div>

      <div className="admin-sellers-toolbar">

        <div className="admin-sellers-search">

          <Search size={18} />

          <input
            value={search}
            onChange={event => {
              setSearch(event.target.value)
              setPage(1)
            }}
            placeholder="Search by email or store..."
            maxLength={190}
            aria-label="Search sellers"
          />

        </div>

        <select
          value={status}
          aria-label="Filter seller status"
          onChange={event => {
            setStatus(event.target.value)
            setPage(1)
          }}
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

      </div>

      <div className="admin-sellers-table-wrap">

        <table className="admin-sellers-table">

          <thead>
            <tr>
              <th>SELLER</th>
              <th>STORE</th>
              <th>TENANT</th>
              <th>CURRENCY</th>
              <th>CREATED</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>

          <tbody>

            {loading ? (
              <tr>
                <td colSpan={7} className="admin-sellers-empty">
                  <RefreshCw size={23} className="spin" />
                  Loading seller accounts...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={7} className="admin-sellers-empty">
                  Unable to load seller accounts.
                </td>
              </tr>
            ) : sellers.length === 0 ? (
              <tr>
                <td colSpan={7} className="admin-sellers-empty">
                  No matching sellers found.
                </td>
              </tr>
            ) : sellers.map(seller => {
              const active = Number(seller.is_active) === 1

              return (
                <tr key={seller.id}>

                  <td>
                    <div className="admin-sellers-person">
                      <div className="admin-sellers-avatar">
                        {seller.email.charAt(0).toUpperCase()}
                      </div>

                      <div>
                        <strong>{seller.email}</strong>
                        <small>Seller #{seller.id}</small>
                      </div>
                    </div>
                  </td>

                  <td>
                    <strong>{seller.store_name}</strong>
                    <small>Store #{seller.store_id}</small>
                  </td>

                  <td>#{seller.tenant_id}</td>

                  <td>{seller.currency}</td>

                  <td>{formatDate(seller.created_at)}</td>

                  <td>
                    <span
                      className={
                        active
                          ? 'admin-sellers-status active'
                          : 'admin-sellers-status inactive'
                      }
                    >
                      {active ? 'Active' : 'Inactive'}
                    </span>
                  </td>

                  <td>
                    <button
                      className={
                        active
                          ? 'admin-sellers-toggle deactivate'
                          : 'admin-sellers-toggle activate'
                      }
                      onClick={() => toggleSellerStatus(seller)}
                      disabled={busy}
                    >
                      {active
                        ? <Ban size={15} />
                        : <CheckCircle2 size={15} />
                      }

                      {active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>

                </tr>
              )
            })}

          </tbody>

        </table>

      </div>

      <div className="admin-sellers-pagination">

        <span>
          Page {page} of {Math.max(1, pagination.total_pages)}
        </span>

        <div>

          <button
            onClick={() => setPage(value => value - 1)}
            disabled={loading || page <= 1}
            aria-label="Previous page"
          >
            <ChevronLeft size={18} />
          </button>

          <button
            onClick={() => setPage(value => value + 1)}
            disabled={
              loading ||
              page >= pagination.total_pages
            }
            aria-label="Next page"
          >
            <ChevronRight size={18} />
          </button>

        </div>

      </div>

      {showForm && (

        <div className="admin-sellers-modal-backdrop">

          <form
            className="admin-sellers-modal"
            onSubmit={createSeller}
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-seller-title"
          >

            <div className="admin-sellers-modal-header">

              <div>
                <span className="admin-sellers-kicker">
                  SELLER ACCOUNT
                </span>

                <h3 id="new-seller-title">
                  Add new <em>seller.</em>
                </h3>
              </div>

              <button
                type="button"
                className="admin-sellers-close"
                onClick={closeForm}
                disabled={busy}
                aria-label="Close form"
              >
                <X size={21} />
              </button>

            </div>

            {formError && (
              <div
                className="admin-sellers-alert error"
                role="alert"
              >
                {formError}
              </div>
            )}

            <label className="admin-sellers-field">

              EMAIL ADDRESS

              <input
                type="email"
                value={form.email}
                onChange={event => setForm(previous => ({
                  ...previous,
                  email: event.target.value
                }))}
                placeholder="seller@example.com"
                maxLength={190}
                required
                disabled={busy}
              />

            </label>

            <label className="admin-sellers-field">

              PASSWORD

              <div className="admin-sellers-password">

                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={event => setForm(previous => ({
                    ...previous,
                    password: event.target.value
                  }))}
                  placeholder="Enter password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  disabled={busy}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />
                  }
                </button>

              </div>

            </label>

            <label className="admin-sellers-field">

              ASSIGN STORE

              <div className="admin-sellers-store-select">

                <Store size={18} />

                <select
                  value={form.store_id}
                  onChange={event => setForm(previous => ({
                    ...previous,
                    store_id: event.target.value
                  }))}
                  required
                  disabled={loadingStores || busy}
                >

                  <option value="">
                    {loadingStores
                      ? 'Loading stores...'
                      : 'Select a store'}
                  </option>

                  {stores.map(store => (
                    <option
                      key={store.id}
                      value={store.id}
                    >
                      {store.name} — #{store.id}
                    </option>
                  ))}

                </select>

              </div>

            </label>

            {form.store_id && (() => {
              const selectedStore = stores.find(
                store => String(store.id) === form.store_id
              )

              return selectedStore ? (
                <div className="admin-sellers-store-summary">
                  <span>
                    Tenant #{selectedStore.tenant_id}
                  </span>

                  <span>
                    Currency: {selectedStore.currency}
                  </span>
                </div>
              ) : null
            })()}

            <div className="admin-sellers-modal-actions">

              <button
                type="button"
                className="admin-sellers-secondary"
                onClick={closeForm}
                disabled={busy}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="admin-sellers-primary"
                disabled={
                  busy ||
                  loadingStores ||
                  !form.store_id
                }
              >
                {busy
                  ? <RefreshCw size={16} className="spin" />
                  : <UserPlus size={16} />
                }

                {busy ? 'Creating...' : 'Create seller'}
              </button>

            </div>

          </form>

        </div>

      )}

    </section>
  )
}

export default AdminSellers