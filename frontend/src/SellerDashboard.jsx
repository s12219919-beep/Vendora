
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Store,
  Package,
  ShoppingBag,
  TrendingUp,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  Plus,
  Pencil,
  Trash2,
  LogOut,
  X,
  RefreshCw
} from 'lucide-react'
import './App.css'

const API = '/api/seller'
const TOKEN_KEY = 'vendoraSellerToken'
const SELLER_KEY = 'vendoraSeller'

function SellerDashboard({ onClose }) {
  const [token, setToken] = useState('')
  const [seller, setSeller] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    title: '',
    sku: '',
    category: '',
    price: '',
    stock_qty: ''
  })

  const request = async (path, options = {}, authToken = token) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...options.headers
      }
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw new Error(data.message || 'Something went wrong')
    }

    return data
  }

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(SELLER_KEY)
    setToken('')
    setSeller(null)
    setProducts([])
    setPassword('')
    setEmail('')
    setError('')
    setSuccess('')
    setShowForm(false)
  }

  const loadDashboard = async (activeToken = token) => {
    try {
      setLoading(true)
      setError('')

      const [profileData, productsData] = await Promise.all([
        request('/profile', {}, activeToken),
        request('/products', {}, activeToken)
      ])

      const currentSeller = profileData.seller || profileData

      setSeller(previous => ({
        ...(previous || {}),
        ...(currentSeller || {})
      }))

      setProducts(productsData.products || [])
    } catch (err) {
      const message = err.message.toLowerCase()

      if (
        message.includes('token') ||
        message.includes('unauthorized') ||
        message.includes('expired')
      ) {
        logout()
        setError('Your session has expired. Please sign in again.')
      } else {
        setError(err.message)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async event => {
    event.preventDefault()

    const formData = new FormData(event.currentTarget)
    const loginEmail = String(formData.get('email') || '').trim().toLowerCase()
    const loginPassword = String(formData.get('password') || '')

    try {
      setLoading(true)
      setError('')

      const data = await request(
        '/login',
        {
          method: 'POST',
          body: JSON.stringify({
            email: loginEmail,
            password: loginPassword
          })
        },
        ''
      )

      if (!data.token) {
        throw new Error(data.message || 'Login failed')
      }

      localStorage.setItem(TOKEN_KEY, data.token)
      localStorage.setItem(SELLER_KEY, JSON.stringify(data.seller))

      setToken(data.token)
      setSeller(data.seller)
      setPassword('')

      await loadDashboard(data.token)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const openAddForm = () => {
    setEditingProduct(null)
    setForm({
      title: '',
      sku: '',
      category: '',
      price: '',
      stock_qty: ''
    })
    setShowForm(true)
    setError('')
    setSuccess('')
  }

  const openEditForm = product => {
    setEditingProduct(product)
    setForm({
      title: product.title || '',
      sku: product.sku || '',
      category: product.category || '',
      price: product.price ?? '',
      stock_qty: product.stock_qty ?? ''
    })
    setShowForm(true)
    setError('')
    setSuccess('')
  }

  const saveProduct = async event => {
    event.preventDefault()

    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const body = {
        ...form,
        price: Number(form.price),
        stock_qty: Number(form.stock_qty)
      }

      if (editingProduct) {
        await request(`/products/${editingProduct.id}`, {
          method: 'PUT',
          body: JSON.stringify(body)
        })
        setSuccess('Product updated successfully.')
      } else {
        await request('/products', {
          method: 'POST',
          body: JSON.stringify(body)
        })
        setSuccess('Product added successfully.')
      }

      setShowForm(false)
      await loadDashboard()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const deactivateProduct = async product => {
    if (!window.confirm(`Deactivate "${product.title}"?`)) return

    try {
      setError('')
      setSuccess('')
      await request(`/products/${product.id}`, { method: 'DELETE' })
      setSuccess('Product deactivated successfully.')
      await loadDashboard()
    } catch (err) {
      setError(err.message)
    }
  }

  const formatPrice = value => {
    const number = Number(value)
    return Number.isFinite(number) ? `$${number.toFixed(2)}` : '$0.00'
  }

  const activeProducts = products.filter(
    product => Number(product.is_active) === 1
  )

  const totalStock = activeProducts.reduce(
    (total, product) => total + Number(product.stock_qty || 0),
    0
  )

  if (!token) {
    return (
      <main className="seller-access-page">
        <header className="seller-access-header">
          <button className="seller-access-back" onClick={onClose}>
            <ArrowLeft size={16} />
            Back to storefront
          </button>

          <button className="seller-access-brand" onClick={onClose}>
            vendora<span>.</span>
          </button>

          <span className="seller-access-label">SELLER ACCESS</span>
        </header>

        <section className="seller-access-content">
          <div className="seller-access-intro">
            <span className="seller-access-kicker">SELLER WORKSPACE</span>

            <h1>
              Your store.
              <br />
              Your <em>next chapter.</em>
            </h1>

            <p>
              Everything you need to manage your products and grow your
              business, all in one place.
            </p>

            <div className="seller-access-note">
              <span>01</span>
              <span>YOUR BUSINESS, ALL IN ONE PLACE</span>
            </div>
          </div>

          <div className="seller-access-card">
            <span className="seller-access-card-label">WELCOME BACK</span>

            <h2>
              Sign in to your
              <br />
              <em>workspace.</em>
            </h2>

            <p className="seller-access-card-description">
              Enter your seller account details to continue.
            </p>

            <form className="seller-access-form" onSubmit={handleLogin}>
              <label htmlFor="seller-email">EMAIL ADDRESS</label>

              <div className="seller-access-input">
                <Mail size={17} />
                <input
                  id="seller-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@yourstore.com"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  required
                />
              </div>

              <label htmlFor="seller-password">PASSWORD</label>

              <div className="seller-access-input">
                <LockKeyhole size={17} />
                <input
                  id="seller-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  required
                />

                <button
                  type="button"
                  className="seller-access-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              {error && (
                <div className="seller-alert error">{error}</div>
              )}

              <button
                className="seller-access-submit"
                type="submit"
                disabled={loading}
              >
                {loading ? 'PLEASE WAIT...' : 'SIGN IN TO DASHBOARD'}
                <ArrowUpRight size={18} />
              </button>
            </form>

            <div className="seller-access-footer">
              <LockKeyhole size={14} />
              SECURE SELLER PORTAL
              <span>POWERED BY VENDORA</span>
            </div>
          </div>
        </section>

        <footer className="seller-access-bottom">
          <span>VENDORA — THE ART OF DISCOVERING</span>
          <span>A curated world of shopping, made for you.</span>
        </footer>
      </main>
    )
  }

  return (
    <main className="seller-dashboard">
      <header className="seller-dashboard-header">
        <button className="seller-brand" onClick={onClose}>
          vendora<span>.</span>
        </button>

        <div className="seller-header-right">
          <span>SELLER WORKSPACE</span>
          <button onClick={logout}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </header>

      <section className="seller-dashboard-content">
        <div className="seller-dashboard-heading">
          <div>
            <div className="seller-login-kicker">
              <span />
              YOUR STORE AT A GLANCE
            </div>

            <h1>
              Good to have
              <br />
              <em>you back.</em>
            </h1>

            <p>
              Manage your products and keep your store moving forward.
            </p>
          </div>

          <button className="seller-add-main" onClick={openAddForm}>
            <Plus size={18} />
            Add new product
          </button>
        </div>

        {error && <div className="seller-alert error">{error}</div>}
        {success && <div className="seller-alert success">{success}</div>}

        <div className="seller-stats">
          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <Package size={20} />
            </span>
            <span className="seller-stat-label">TOTAL PRODUCTS</span>
            <strong>{products.length}</strong>
            <span className="seller-stat-note">In your catalogue</span>
          </div>

          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <Store size={20} />
            </span>
            <span className="seller-stat-label">ACTIVE PRODUCTS</span>
            <strong>{activeProducts.length}</strong>
            <span className="seller-stat-note">Currently visible</span>
          </div>

          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <ShoppingBag size={20} />
            </span>
            <span className="seller-stat-label">AVAILABLE STOCK</span>
            <strong>{totalStock}</strong>
            <span className="seller-stat-note">Items in inventory</span>
          </div>

          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <TrendingUp size={20} />
            </span>
            <span className="seller-stat-label">STORE STATUS</span>
            <strong className="seller-open-status">Active</strong>
            <span className="seller-stat-note">Your workspace is ready</span>
          </div>
        </div>

        <section className="seller-products-section">
          <div className="seller-products-heading">
            <div>
              <span>YOUR INVENTORY</span>
              <h2>
                Product <em>collection.</em>
              </h2>
            </div>

            <button
              className="seller-refresh"
              onClick={() => loadDashboard()}
              disabled={loading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="seller-empty">
              <RefreshCw className="spin" size={24} />
              <p>Loading your collection...</p>
            </div>
          ) : products.length === 0 ? (
            <div className="seller-empty">
              <Package size={34} />
              <h3>Your collection starts here.</h3>
              <p>Add your first product to bring your store to life.</p>
              <button className="seller-add-main" onClick={openAddForm}>
                <Plus size={17} />
                Add your first product
              </button>
            </div>
          ) : (
            <div className="seller-table-wrap">
              <table className="seller-table">
                <thead>
                  <tr>
                    <th>PRODUCT</th>
                    <th>SKU</th>
                    <th>CATEGORY</th>
                    <th>PRICE</th>
                    <th>STOCK</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>

                <tbody>
                  {products.map(product => (
                    <tr key={product.id}>
                      <td className="seller-product-name">
                        <span className="seller-product-letter">
                          {product.title?.charAt(0)?.toUpperCase() || 'V'}
                        </span>
                        <strong>{product.title}</strong>
                      </td>

                      <td>{product.sku || '—'}</td>
                      <td>{product.category || 'Uncategorized'}</td>
                      <td>{formatPrice(product.price)}</td>
                      <td>{product.stock_qty}</td>

                      <td>
                        <span
                          className={
                            Number(product.is_active) === 1
                              ? 'seller-status active'
                              : 'seller-status inactive'
                          }
                        >
                          {Number(product.is_active) === 1
                            ? 'Active'
                            : 'Inactive'}
                        </span>
                      </td>

                      <td>
                        <div className="seller-row-actions">
                          <button
                            onClick={() => openEditForm(product)}
                            aria-label="Edit product"
                          >
                            <Pencil size={16} />
                          </button>

                          {Number(product.is_active) === 1 && (
                            <button
                              onClick={() => deactivateProduct(product)}
                              aria-label="Deactivate product"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>

      {showForm && (
        <div className="seller-modal-backdrop">
          <form className="seller-modal" onSubmit={saveProduct}>
            <div className="seller-modal-heading">
              <div>
                <span>YOUR INVENTORY</span>
                <h2>
                  {editingProduct ? 'Edit product.' : 'New product.'}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close"
              >
                <X size={21} />
              </button>
            </div>

            <label>PRODUCT NAME</label>
            <input
              value={form.title}
              onChange={event =>
                setForm({ ...form, title: event.target.value })
              }
              placeholder="Enter product name"
              required
            />

            <label>SKU</label>
            <input
              value={form.sku}
              onChange={event =>
                setForm({ ...form, sku: event.target.value })
              }
              placeholder="Product SKU"
              required
            />

            <label>CATEGORY</label>
            <input
              value={form.category}
              onChange={event =>
                setForm({ ...form, category: event.target.value })
              }
              placeholder="e.g. Home, Fashion, Electronics"
            />

            <div className="seller-form-row">
              <div>
                <label>PRICE</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={event =>
                    setForm({ ...form, price: event.target.value })
                  }
                  placeholder="0.00"
                  required
                />
              </div>

              <div>
                <label>STOCK QUANTITY</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.stock_qty}
                  onChange={event =>
                    setForm({ ...form, stock_qty: event.target.value })
                  }
                  placeholder="0"
                  required
                />
              </div>
            </div>

            {error && <div className="seller-alert error">{error}</div>}

            <button className="seller-submit" type="submit" disabled={saving}>
              {saving
                ? 'SAVING...'
                : editingProduct
                  ? 'SAVE CHANGES'
                  : 'ADD PRODUCT'}
              <ArrowUpRight size={18} />
            </button>
          </form>
        </div>
      )}
    </main>
  )
}

export default SellerDashboard
