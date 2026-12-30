import { useRef, useState } from 'react'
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
  RefreshCw,
  RotateCcw,
  Image,
  Search
} from 'lucide-react'
import './App.css'
import './SellerDashboard.css'
import SellerOrders from './SellerOrders'
import SellerStore from './SellerStore'
import { Settings as StoreSettingsIcon } from 'lucide-react'
import SellerRegister from './SellerRegister'

const API = '/api/seller'

const emptyForm = {
  title: '',
  sku: '',
  category: '',
  price: '',
  stock_qty: '',
  image_url: ''
}

function SellerDashboard({ onClose }) {
  const [token, setToken] = useState('')
  const [showRegister, setShowRegister] = useState(false)
  const [activeSection, setActiveSection] = useState('products')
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
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [form, setForm] = useState({ ...emptyForm })
  const [formError, setFormError] = useState('')

  const actionLock = useRef(false)

  const request = async (
    path,
    options = {},
    authToken = token
  ) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken
          ? { Authorization: `Bearer ${authToken}` }
          : {}),
        ...options.headers
      }
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok || !data.success) {
      const requestError = new Error(
        data.message || 'Something went wrong'
      )

      requestError.status = response.status

      throw requestError
    }

    return data
  }

  const logout = async () => {
  if (token) {
    try {
      const response = await fetch('/api/seller/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      if (!response.ok && response.status !== 401) {
        throw new Error('Logout failed')
      }
    } catch {
      alert('Unable to sign out. Please try again.')
      return
    }
  }
    localStorage.removeItem('vendoraSellerToken')
    localStorage.removeItem('vendoraSeller')

    setToken('')
    setActiveSection('products')
    setSeller(null)
    setProducts([])
    setPassword('')
    setEmail('')
    setError('')
    setSuccess('')
    setShowForm(false)
    setEditingProduct(null)
    setForm({ ...emptyForm })
    setSearch('')
    setStatusFilter('all')
    setFormError('')
    setShowPassword(false)
  }

  const handleError = (err, inForm = false) => {
    if (err.status === 401 || err.status === 403) {
      logout()

      setError(
        'Your session has expired or access is unavailable. Please sign in again.'
      )

      return
    }

    if (inForm) {
      setFormError(err.message)
    } else {
      setError(err.message)
    }
  }

  const loadDashboard = async (
    activeToken = token
  ) => {
    try {
      setLoading(true)
      setError('')

      const [profileData, productsData] =
        await Promise.all([
          request('/profile', {}, activeToken),
          request('/products', {}, activeToken)
        ])

      if (profileData.seller?.role !== 'seller') {
        const accessError = new Error(
          'Seller access required'
        )

        accessError.status = 403

        throw accessError
      }

      setSeller(profileData.seller)
      setProducts(productsData.products || [])

    } catch (err) {
      handleError(err)
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async event => {
    event.preventDefault()

    if (actionLock.current) return

    setError('')
    setSuccess('')

    if (!email.trim() || !password) {
      setError('Email and password are required.')
      return
    }

    actionLock.current = true
    setLoading(true)

    try {
      const data = await request(
        '/login',
        {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password
          })
        },
        ''
      )

      if (
        !data.token ||
        data.seller?.role !== 'seller'
      ) {
        throw new Error(
          'Unable to sign in to the seller workspace.'
        )
      }

      localStorage.removeItem('vendoraSellerToken')
      localStorage.removeItem('vendoraSeller')

      setToken(data.token)
      setSeller(data.seller)
      setPassword('')

      await loadDashboard(data.token)

    } catch (err) {
      setError(err.message)
    } finally {
      actionLock.current = false
      setLoading(false)
    }
  }

  const openAddForm = () => {
    setEditingProduct(null)
    setForm({ ...emptyForm })
    setShowForm(true)
    setFormError('')
    setError('')
    setSuccess('')
  }

  const openEditForm = product => {
    setEditingProduct(product)

    setForm({
      title: product.title || '',
      sku: product.sku || '',
      category: product.category || '',
      price: String(product.price ?? ''),
      stock_qty: String(product.stock_qty ?? ''),
      image_url: product.image_url || ''
    })

    setShowForm(true)
    setFormError('')
    setError('')
    setSuccess('')
  }

  const closeForm = () => {
    if (saving) return

    setShowForm(false)
    setEditingProduct(null)
    setForm({ ...emptyForm })
    setFormError('')
  }

  const updateField = (field, value) => {
    setForm(previous => ({
      ...previous,
      [field]: value
    }))

    setFormError('')
  }

  const validateForm = () => {
    if (
      !form.title.trim() ||
      form.title.trim().length > 200
    ) {
      return 'Enter a valid product name.'
    }

    if (
      !form.sku.trim() ||
      form.sku.trim().length > 40
    ) {
      return 'Enter a valid SKU.'
    }

    if (
      !form.category.trim() ||
      form.category.trim().length > 60
    ) {
      return 'Enter a valid category.'
    }

    if (
      !/^\d{1,8}(\.\d{1,2})?$/.test(
        String(form.price)
      ) ||
      Number(form.price) > 99999999.99
    ) {
      return 'Enter a valid price with up to two decimal places.'
    }

    if (
      !/^\d+$/.test(String(form.stock_qty)) ||
      !Number.isInteger(Number(form.stock_qty)) ||
      Number(form.stock_qty) > 2147483647
    ) {
      return 'Stock must be a valid non-negative integer.'
    }

    if (form.image_url.trim()) {
      try {
        const url = new URL(form.image_url.trim())

        if (
          !['http:', 'https:'].includes(url.protocol) ||
          url.username ||
          url.password ||
          form.image_url.trim().length > 2048
        ) {
          return 'Enter a valid HTTP or HTTPS image URL.'
        }
      } catch {
        return 'Enter a valid image URL.'
      }
    }

    return ''
  }

  const saveProduct = async event => {
    event.preventDefault()

    if (actionLock.current) return

    setFormError('')

    const validationError = validateForm()

    if (validationError) {
      setFormError(validationError)
      return
    }

    actionLock.current = true
    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const body = {
        title: form.title.trim(),
        sku: form.sku.trim(),
        category: form.category.trim(),
        price: Number(form.price),
        stock_qty: Number(form.stock_qty),
        image_url: form.image_url.trim() || null
      }

      if (editingProduct) {
        await request(
          `/products/${editingProduct.id}`,
          {
            method: 'PUT',
            body: JSON.stringify(body)
          }
        )

        setSuccess('Product updated successfully.')
      } else {
        await request('/products', {
          method: 'POST',
          body: JSON.stringify(body)
        })

        setSuccess('Product added successfully.')
      }

      setShowForm(false)
      setEditingProduct(null)
      setForm({ ...emptyForm })

      await loadDashboard()

    } catch (err) {
      handleError(err, true)
    } finally {
      actionLock.current = false
      setSaving(false)
    }
  }

  const toggleProductStatus = async product => {
    if (actionLock.current) return

    const isActive = Number(product.is_active) === 1

    if (
      !window.confirm(
        `${isActive ? 'Deactivate' : 'Activate'} "${product.title}"?`
      )
    ) {
      return
    }

    actionLock.current = true
    setSaving(true)
    setError('')
    setSuccess('')

    try {
      if (isActive) {
        await request(`/products/${product.id}`, {
          method: 'DELETE'
        })

        setSuccess(
          'Product deactivated successfully.'
        )
      } else {
        await request(`/products/${product.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            is_active: 1
          })
        })

        setSuccess(
          'Product activated successfully.'
        )
      }

      await loadDashboard()

    } catch (err) {
      handleError(err)
    } finally {
      actionLock.current = false
      setSaving(false)
    }
  }

  const refreshDashboard = async () => {
    if (actionLock.current) return

    actionLock.current = true

    try {
      await loadDashboard()
    } finally {
      actionLock.current = false
    }
  }

  const currency = products[0]?.currency || null

  const formatPrice = (value, currencyCode) => {
    const number = Number(value)

    if (!Number.isFinite(number)) return '—'

    if (!currencyCode) {
      return number.toFixed(2)
    }

    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currencyCode
      }).format(number)
    } catch {
      return `${number.toFixed(2)} ${currencyCode}`
    }
  }

  const formatNumber = value =>
    new Intl.NumberFormat('en-US').format(
      Number(value || 0)
    )

  const activeProducts = products.filter(
    product => Number(product.is_active) === 1
  )

  const totalStock = activeProducts.reduce(
    (total, product) =>
      total + Number(product.stock_qty || 0),
    0
  )

  const outOfStock = activeProducts.filter(
    product => Number(product.stock_qty) === 0
  ).length

  const filteredProducts = products.filter(product => {
    const query = search.trim().toLowerCase()

    const matchesSearch =
      !query ||
      [
        product.title,
        product.sku,
        product.category
      ].some(value =>
        String(value || '')
          .toLowerCase()
          .includes(query)
      )

    const isActive =
      Number(product.is_active) === 1

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && isActive) ||
      (statusFilter === 'inactive' && !isActive) ||
      (
        statusFilter === 'out_of_stock' &&
        isActive &&
        Number(product.stock_qty) === 0
      )

    return matchesSearch && matchesStatus
  })

  const busy = loading || saving

  if (showRegister && !token) {
  return (
    <SellerRegister
      onClose={onClose}
      onBack={registeredEmail => {
        setShowRegister(false)
        setEmail(registeredEmail || '')
        setPassword('')
        setError('')
        setSuccess('')
      }}
    />
  )
}

  if (!token) {
    return (
      <main className="seller-access-page">
        <header className="seller-access-header">
          <button
            className="seller-access-back"
            onClick={onClose}
            disabled={loading}
          >
            <ArrowLeft size={16} />
            Back to storefront
          </button>

          <button
            className="seller-access-brand"
            onClick={onClose}
            disabled={loading}
          >
            vendora<span>.</span>
          </button>

          <span className="seller-access-label">
            SELLER ACCESS
          </span>
        </header>

        <section className="seller-access-content">
          <div className="seller-access-intro">
            <span className="seller-access-kicker">
              SELLER WORKSPACE
            </span>

            <h1>
              Your store.
              <br />
              Your <em>next chapter.</em>
            </h1>

            <p>
              Everything you need to manage your products
              and grow your business, all in one place.
            </p>

            <div className="seller-access-note">
              <span>01</span>
              <span>YOUR BUSINESS, ALL IN ONE PLACE</span>
            </div>
          </div>

          <div className="seller-access-card">
            <span className="seller-access-card-label">
              WELCOME BACK
            </span>

            <h2>
              Sign in to your
              <br />
              <em>workspace.</em>
            </h2>

            <p className="seller-access-card-description">
              Enter your seller account details to continue.
            </p>

            <form
              className="seller-access-form"
              onSubmit={handleLogin}
            >
              <label htmlFor="seller-email">
                EMAIL ADDRESS
              </label>

              <div className="seller-access-input">
                <Mail size={17} />

                <input
                  id="seller-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@yourstore.com"
                  value={email}
                  onChange={event =>
                    setEmail(event.target.value)
                  }
                  maxLength={190}
                  disabled={loading}
                  required
                />
              </div>

              <label htmlFor="seller-password">
                PASSWORD
              </label>

              <div className="seller-access-input">
                <LockKeyhole size={17} />

                <input
                  id="seller-password"
                  name="password"
                  type={
                    showPassword
                      ? 'text'
                      : 'password'
                  }
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={event =>
                    setPassword(event.target.value)
                  }
                  disabled={loading}
                  required
                />

                <button
                  type="button"
                  className="seller-access-toggle"
                  onClick={() =>
                    setShowPassword(previous => !previous)
                  }
                  aria-label={
                    showPassword
                      ? 'Hide password'
                      : 'Show password'
                  }
                  disabled={loading}
                >
                  {showPassword
                    ? <EyeOff size={17} />
                    : <Eye size={17} />}
                </button>
              </div>

              {error && (
                <div
                  className="seller-alert error"
                  role="alert"
                >
                  {error}
                </div>
              )}

              <button
                className="seller-access-submit"
                type="submit"
                disabled={loading}
              >
                {loading
                  ? 'PLEASE WAIT...'
                  : 'SIGN IN TO DASHBOARD'}

                {loading
                  ? <RefreshCw className="spin" size={18} />
                  : <ArrowUpRight size={18} />}
              </button>
       </form>

<div className="seller-register-switch">
  <span>New to Vendora?</span>

  <button
    type="button"
    onClick={() => {
      setError('')
      setPassword('')
      setShowRegister(true)
      window.scrollTo(0, 0)
    }}
    disabled={loading}
  >
    Create a store
    <ArrowUpRight size={15} />
  </button>
</div>

<div className="seller-access-footer">
  
              <Store size={14} />
              SELLER WORKSPACE
              <span>POWERED BY VENDORA</span>
            </div>
          </div>
        </section>

        <footer className="seller-access-bottom">
          <span>
            VENDORA — THE ART OF DISCOVERING
          </span>

          <span>
            A curated world of shopping, made for you.
          </span>
        </footer>
      </main>
    )
  }

  return (
    <main className="seller-dashboard">
      <header className="seller-dashboard-header">
        <button
          className="seller-brand"
          onClick={onClose}
          disabled={busy}
        >
          vendora<span>.</span>
        </button>

        <div className="seller-header-right">
          <span>SELLER WORKSPACE</span>

          <button
            onClick={logout}
            disabled={busy}
          >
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
              Manage your products and keep your
              store moving forward.
            </p>

            <div className="seller-store-info">
              <span>
                <Store size={15} />
                Store #{seller?.store_id}
              </span>

              {currency && (
                <span>Currency: {currency}</span>
              )}

              <span>{seller?.email}</span>
            </div>
          </div>

          {activeSection === 'products' && (
  <button
    className="seller-add-main"
    onClick={openAddForm}
    disabled={busy}
  >
    <Plus size={18} />
    Add new product
  </button>
)}
        </div>

        {error && (
          <div
            className="seller-alert error"
            role="alert"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            className="seller-alert success"
            role="status"
          >
            {success}
          </div>
        )}
         
          
          <nav className="seller-dashboard-tabs">

  <button
    className={
      activeSection === 'products' ? 'active' : ''
    }
    onClick={() => setActiveSection('products')}
    disabled={busy}
  >
    <Package size={18} />
    Products
  </button>

  <button
    className={
      activeSection === 'orders' ? 'active' : ''
    }
    onClick={() => setActiveSection('orders')}
    disabled={busy}
  >
    <ShoppingBag size={18} />
    Orders
  </button>

  <button
    className={
      activeSection === 'store' ? 'active' : ''
    }
    onClick={() => setActiveSection('store')}
    disabled={busy}
  >
    <StoreSettingsIcon size={18} />
    Store Settings
  </button>

</nav>

{activeSection === 'store' ? (
  <SellerStore token={token} />
) : activeSection === 'orders' ? (
  <SellerOrders token={token} />
) : (
  <>

        <div className="seller-stats">
          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <Package size={20} />
            </span>

            <span className="seller-stat-label">
              TOTAL PRODUCTS
            </span>

            <strong>
              {loading ? '—' : formatNumber(products.length)}
            </strong>

            <span className="seller-stat-note">
              In your catalogue
            </span>
          </div>

          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <Store size={20} />
            </span>

            <span className="seller-stat-label">
              ACTIVE PRODUCTS
            </span>

            <strong>
              {loading
                ? '—'
                : formatNumber(activeProducts.length)}
            </strong>

            <span className="seller-stat-note">
              Currently active
            </span>
          </div>

          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <ShoppingBag size={20} />
            </span>

            <span className="seller-stat-label">
              AVAILABLE STOCK
            </span>

            <strong>
              {loading ? '—' : formatNumber(totalStock)}
            </strong>

            <span className="seller-stat-note">
              Items in active inventory
            </span>
          </div>

          <div className="seller-stat-card">
            <span className="seller-stat-icon">
              <TrendingUp size={20} />
            </span>

            <span className="seller-stat-label">
              OUT OF STOCK
            </span>

            <strong>
              {loading ? '—' : formatNumber(outOfStock)}
            </strong>

            <span className="seller-stat-note">
              Products requiring attention
            </span>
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
              onClick={refreshDashboard}
              disabled={busy}
            >
              <RefreshCw
                size={16}
                className={loading ? 'spin' : ''}
              />

              Refresh
            </button>
          </div>

          <div className="seller-inventory-toolbar">
            <label className="seller-inventory-search">
              <Search size={18} />

              <input
                type="search"
                placeholder="Search products..."
                value={search}
                onChange={event =>
                  setSearch(event.target.value)
                }
                aria-label="Search products"
              />
            </label>

            <select
              className="seller-inventory-filter"
              value={statusFilter}
              onChange={event =>
                setStatusFilter(event.target.value)
              }
              aria-label="Filter products"
            >
              <option value="all">
                All products
              </option>

              <option value="active">
                Active
              </option>

              <option value="inactive">
                Inactive
              </option>

              <option value="out_of_stock">
                Out of stock
              </option>
            </select>

            <span className="seller-inventory-count">
              {filteredProducts.length} products
            </span>
          </div>

          {loading ? (
            <div className="seller-empty">
              <RefreshCw
                className="spin"
                size={24}
              />

              <p>Loading your collection...</p>
            </div>
          ) : error && products.length === 0 ? (
            <div className="seller-empty">
              <Package size={34} />

              <h3>Unable to load your collection.</h3>

              <button
                className="seller-add-main"
                onClick={refreshDashboard}
                disabled={busy}
              >
                <RefreshCw size={17} />
                Try again
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="seller-empty">
              <Package size={34} />

              <h3>Your collection starts here.</h3>

              <p>
                Add your first product to bring
                your store to life.
              </p>

              <button
                className="seller-add-main"
                onClick={openAddForm}
                disabled={busy}
              >
                <Plus size={17} />
                Add your first product
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="seller-empty">
              <Search size={34} />

              <h3>No products found.</h3>

              <p>
                Try changing your search or filters.
              </p>

              <button
                className="seller-add-main"
                onClick={() => {
                  setSearch('')
                  setStatusFilter('all')
                }}
              >
                Clear filters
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
                  {filteredProducts.map(product => (
                    <tr key={product.id}>
                      <td className="seller-product-name">
                        <span className="seller-product-letter seller-product-thumbnail">
                          {product.title
                            ?.charAt(0)
                            ?.toUpperCase() || 'V'}

                          {product.image_url && (
                            <img
                              src={product.image_url}
                              alt={product.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={event => {
                                event.currentTarget.hidden = true
                              }}
                              onLoad={event => {
                                event.currentTarget.hidden = false
                              }}
                            />
                          )}
                        </span>

                        <strong>{product.title}</strong>
                      </td>

                      <td>{product.sku || '—'}</td>

                      <td>
                        {product.category || 'Uncategorized'}
                      </td>

                      <td className="seller-product-price">
                        {formatPrice(
                          product.price,
                          product.currency
                        )}
                      </td>

                      <td>
                        <span
                          className={
                            Number(product.stock_qty) === 0
                              ? 'seller-stock-empty'
                              : 'seller-stock-available'
                          }
                        >
                          {formatNumber(product.stock_qty)}
                        </span>
                      </td>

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
                            onClick={() =>
                              openEditForm(product)
                            }
                            aria-label="Edit product"
                            title="Edit product"
                            disabled={busy}
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            onClick={() =>
                              toggleProductStatus(product)
                            }
                            aria-label={
                              Number(product.is_active) === 1
                                ? 'Deactivate product'
                                : 'Activate product'
                            }
                            title={
                              Number(product.is_active) === 1
                                ? 'Deactivate product'
                                : 'Activate product'
                            }
                            disabled={busy}
                          >
                            {Number(product.is_active) === 1
                              ? <Trash2 size={16} />
                              : <RotateCcw size={16} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
                </section>
        </>
        )}
      </section>

      {showForm && (
        <div className="seller-modal-backdrop">
          <form
            className="seller-modal"
            onSubmit={saveProduct}
            role="dialog"
            aria-modal="true"
            aria-labelledby="seller-form-title"
          >
            <div className="seller-modal-heading">
              <div>
                <span>YOUR INVENTORY</span>

                <h2 id="seller-form-title">
                  {editingProduct
                    ? 'Edit product.'
                    : 'New product.'}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeForm}
                aria-label="Close"
                disabled={saving}
              >
                <X size={21} />
              </button>
            </div>

            <label htmlFor="seller-product-title">
              PRODUCT NAME
            </label>

            <input
              id="seller-product-title"
              value={form.title}
              onChange={event =>
                updateField('title', event.target.value)
              }
              placeholder="Enter product name"
              maxLength={200}
              disabled={saving}
              required
            />

            <label htmlFor="seller-product-sku">
              SKU
            </label>

            <input
              id="seller-product-sku"
              value={form.sku}
              onChange={event =>
                updateField('sku', event.target.value)
              }
              placeholder="Product SKU"
              maxLength={40}
              disabled={saving}
              required
            />

            <label htmlFor="seller-product-category">
              CATEGORY
            </label>

            <input
              id="seller-product-category"
              value={form.category}
              onChange={event =>
                updateField(
                  'category',
                  event.target.value
                )
              }
              placeholder="e.g. Home, Fashion, Electronics"
              maxLength={60}
              disabled={saving}
              required
            />

            <div className="seller-form-row">
              <div>
                <label htmlFor="seller-product-price">
                  PRICE{currency ? ` (${currency})` : ''}
                </label>

                <input
                  id="seller-product-price"
                  type="number"
                  min="0"
                  max="99999999.99"
                  step="0.01"
                  value={form.price}
                  onChange={event =>
                    updateField('price', event.target.value)
                  }
                  placeholder="0.00"
                  disabled={saving}
                  required
                />
              </div>

              <div>
                <label htmlFor="seller-product-stock">
                  STOCK QUANTITY
                </label>

                <input
                  id="seller-product-stock"
                  type="number"
                  min="0"
                  max="2147483647"
                  step="1"
                  value={form.stock_qty}
                  onChange={event =>
                    updateField(
                      'stock_qty',
                      event.target.value
                    )
                  }
                  placeholder="0"
                  disabled={saving}
                  required
                />
              </div>
            </div>

            <label htmlFor="seller-product-image">
              PRODUCT IMAGE URL
            </label>

            <input
              id="seller-product-image"
              type="url"
              value={form.image_url}
              onChange={event =>
                updateField(
                  'image_url',
                  event.target.value
                )
              }
              placeholder="https://example.com/image.jpg"
              maxLength={2048}
              disabled={saving}
            />

            <div className="seller-image-preview">
              <Image size={25} />

              <span>Product image preview</span>

              {/^https?:\/\//i.test(
                form.image_url.trim()
              ) && (
                <img
                  key={form.image_url}
                  src={form.image_url.trim()}
                  alt="Product preview"
                  referrerPolicy="no-referrer"
                  onError={event => {
                    event.currentTarget.hidden = true
                  }}
                />
              )}
            </div>

            {formError && (
              <div
                className="seller-alert error"
                role="alert"
              >
                {formError}
              </div>
            )}

            <button
              className="seller-submit"
              type="submit"
              disabled={saving}
            >
              {saving
                ? 'SAVING...'
                : editingProduct
                  ? 'SAVE CHANGES'
                  : 'ADD PRODUCT'}

              {saving
                ? <RefreshCw className="spin" size={18} />
                : <ArrowUpRight size={18} />}
            </button>
          </form>
        </div>
      )}
    </main>
  )
}

export default SellerDashboard