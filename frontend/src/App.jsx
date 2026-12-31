import ProductImage from './ProductImage'
import StoreBrowser from './StoreBrowser'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Search,
  ShoppingBag,
  UserRound,
  Menu,
  X,
  Sparkles,
  Heart,
  Package,
  Store,
  RefreshCw
} from 'lucide-react'
import './App.css'
import SellerDashboard from './SellerDashboard'
import Login from './Login'
import Register from './Register'
import Cart from './Cart'
import Checkout from './Checkout'
import MyOrders from './MyOrders'
import AdminLogin from './AdminLogin'
import AdminDashboard from './AdminDashboard'

function App() {
  const [products, setProducts] = useState([])
  const [search, setSearch] = useState('')
  const [selectedStore, setSelectedStore] = useState(null)

  const selectedStoreId = selectedStore
    ? String(selectedStore.id)
    : ''
  const [activeCategory, setActiveCategory] = useState('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [favorites, setFavorites] = useState([])
  const [selectedProductId, setSelectedProductId] = useState(null)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailTab, setDetailTab] = useState('Description')
  const [cartCount, setCartCount] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [showSellerDashboard, setShowSellerDashboard] = useState(false)
  const [authPage, setAuthPage] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [customerToken, setCustomerToken] = useState(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [showCart, setShowCart] = useState(false)
  const [showCheckout, setShowCheckout] = useState(false)
  const [showMyOrders, setShowMyOrders] = useState(false)
  const [cartLoading, setCartLoading] = useState(false)
  const [cartMessage, setCartMessage] = useState('')
  const [cartError, setCartError] = useState('')
  const [admin, setAdmin] = useState(null)
  const [adminToken, setAdminToken] = useState(null)
  const [showAdminLogin, setShowAdminLogin] = useState(false)
  const [showAdminDashboard, setShowAdminDashboard] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    setLoading(true)
    setError('')

    const timer = setTimeout(async () => {
      try {

        const params = new URLSearchParams()
        if (search.trim()) params.set('search', search.trim())
        if (selectedStoreId) params.set('store_id', selectedStoreId)

        const response = await fetch(`/api/products?${params}`, {
          signal: controller.signal
        })

        if (!response.ok) throw new Error('Could not load products')

        const data = await response.json()
        if (!controller.signal.aborted) {
          setProducts(data.products || [])
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError('We couldn’t load the products. Please check the server.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, search.trim() ? 350 : 0)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [search, refreshKey, selectedStoreId])

  useEffect(() => {
    if (
      selectedProductId === null ||
      selectedProductId === undefined ||
      selectedProductId === '' ||
      selectedProductId === 'null' ||
      selectedProductId === 'undefined'
    ) {
      setSelectedProduct(null)
      setDetailLoading(false)
      setDetailError('')
      return
    }

    const controller = new AbortController()

    const loadProductDetails = async () => {
      try {
        setDetailLoading(true)
        setDetailError('')
        setSelectedProduct(null)

        const response = await fetch(
          `/api/products/${encodeURIComponent(selectedProductId)}`,
          { signal: controller.signal }
        )

        const data = await response.json()

        if (!response.ok || !data.success || !data.product) {
          throw new Error(data.message || 'Could not load product')
        }

        setSelectedProduct(data.product)
      } catch (err) {
        if (err.name !== 'AbortError') {
          setDetailError('Could not load product details. Please try again.')
        }
      } finally {
        if (!controller.signal.aborted) setDetailLoading(false)
      }
    }

    loadProductDetails()
    return () => controller.abort()
  }, [selectedProductId])

  useEffect(() => {
    if (!customerToken) {
      setCartCount(0)
      return
    }

    const controller = new AbortController()

    const loadCartCount = async () => {
      try {
        const response = await fetch('/api/cart', {
          headers: {
            Authorization: `Bearer ${customerToken}`
          },
          signal: controller.signal
        })

        const data = await response.json()

        if (response.ok && data.success && !controller.signal.aborted) {
          setCartCount(data.cart.count)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Could not load shopping bag')
        }
      }
    }

    loadCartCount()

    return () => controller.abort()
  }, [customerToken])

  useEffect(() => {
    if (
      showCart ||
      showCheckout ||
      showMyOrders ||
      showAdminLogin ||
      showAdminDashboard
    ) {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [
    showCart,
    showCheckout,
    showMyOrders,
    showAdminLogin,
    showAdminDashboard
  ])

  const categories = useMemo(() => {
    const unique = [
      ...new Set(products.map(product => product.category).filter(Boolean))
    ]

    return ['All', ...unique]
  }, [products])

  const filteredProducts = useMemo(() => {
    if (activeCategory === 'All') return products

    return products.filter(
      product => product.category === activeCategory
    )
  }, [products, activeCategory])

  const toggleFavorite = id => {
    setFavorites(current =>
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id]
    )
  }

  const formatPrice = (price, currency) => {
  const value = Number(price)

  if (!Number.isFinite(value)) {
    return '—'
  }

  if (!currency) {
    return value.toFixed(2)
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(value)
  } catch {
    return `${value.toFixed(2)} ${currency}`
  }
}

  const closeProductDetails = () => {
    setSelectedProductId(null)
    setSelectedProduct(null)
    setDetailError('')
    setDetailTab('Description')
    setCartMessage('')
    setCartError('')
  }

  const chooseStore = (store, scrollToShop = false) => {
    closeProductDetails()
    setSelectedStore(store)
    setSearch('')
    setActiveCategory('All')

    if (scrollToShop) {
      requestAnimationFrame(() => {
        document.getElementById('shop')?.scrollIntoView({
          behavior: 'auto'
        })
      })
    }
  }

  const openCart = () => {
    setAccountMenuOpen(false)
    setShowAdminLogin(false)
    setShowAdminDashboard(false)

    if (!customerToken) {
      setAuthPage('login')
      return
    }

    closeProductDetails()
    setShowSellerDashboard(false)
    setAuthPage(null)
    setShowCheckout(false)
    setShowMyOrders(false)
    setShowCart(true)
    window.scrollTo(0, 0)
  }

  const openMyOrders = () => {
    setAccountMenuOpen(false)
    setMenuOpen(false)
    setShowAdminLogin(false)
    setShowAdminDashboard(false)

    if (!customerToken || !customer) {
      setAuthPage('login')
      return
    }

    closeProductDetails()
    setShowSellerDashboard(false)
    setAuthPage(null)
    setShowCart(false)
    setShowCheckout(false)
    setShowMyOrders(true)
    setRefreshKey(key => key + 1)
    window.scrollTo(0, 0)
  }

  const openAdminDashboard = () => {
    setAccountMenuOpen(false)
    setMenuOpen(false)
    closeProductDetails()
    setAuthPage(null)
    setShowSellerDashboard(false)
    setShowCart(false)
    setShowCheckout(false)
    setShowMyOrders(false)

    if (adminToken && admin?.role === 'admin') {
      setShowAdminLogin(false)
      setShowAdminDashboard(true)
    } else {
      setShowAdminDashboard(false)
      setShowAdminLogin(true)
    }

    window.scrollTo(0, 0)
  }

  const handleAdminLogin = (adminData, token) => {
    setAdmin(adminData)
    setAdminToken(token)
    setShowAdminLogin(false)
    setShowAdminDashboard(true)
    setAccountMenuOpen(false)
    window.scrollTo(0, 0)
  }

  const handleAdminLogout = async () => {
  if (adminToken) {
    try {
      const response = await fetch('/api/admin/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`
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

  setAdmin(null)
  setAdminToken(null)
  setShowAdminDashboard(false)
  setShowAdminLogin(true)
  setAccountMenuOpen(false)
  window.scrollTo(0, 0)
}

  const closeAdminDashboard = () => {
    setShowAdminDashboard(false)
    setShowAdminLogin(false)
    setAccountMenuOpen(false)
    setRefreshKey(key => key + 1)
    window.scrollTo(0, 0)
  }

  const addToCart = async productId => {
    if (cartLoading) return

    setCartMessage('')
    setCartError('')

    if (!customerToken) {
      setAuthPage('login')
      return
    }

    try {
      setCartLoading(true)

      const response = await fetch('/api/cart/items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`
        },
        body: JSON.stringify({
          product_id: productId,
          quantity: 1
        })
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Could not add product to bag'
        )
      }

      setCartCount(data.cart.count)
      setCartMessage('Successfully added to your bag.')
    } catch (err) {
      setCartError(err.message)
    } finally {
      setCartLoading(false)
    }
  }

  const handleCustomerLogin = (customerData, token) => {
    setCustomer(customerData)
    setCustomerToken(token)
    setAuthPage(null)
    setAccountMenuOpen(false)
  }

  const handleCustomerLogout = async () => {
  if (customerToken) {
    try {
      const response = await fetch('/api/customer/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${customerToken}`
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

  setCustomer(null)
  setCustomerToken(null)
  setAccountMenuOpen(false)
  setCartCount(0)
  setShowCart(false)
  setShowCheckout(false)
  setShowMyOrders(false)
  setCartMessage('')
  setCartError('')
}

  if (showAdminLogin) {
    return (
      <AdminLogin
        onClose={() => {
          setShowAdminLogin(false)
          setShowAdminDashboard(false)
          window.scrollTo(0, 0)
        }}
        onLogin={handleAdminLogin}
      />
    )
  }

  if (
    showAdminDashboard &&
    adminToken &&
    admin?.role === 'admin'
  ) {
    return (
      <AdminDashboard
        key={admin.id}
        token={adminToken}
        admin={admin}
        onLogout={handleAdminLogout}
        onClose={closeAdminDashboard}
      />
    )
  }

  if (authPage === 'login') {
    return (
      <Login
        onClose={() => setAuthPage(null)}
        onRegister={() => setAuthPage('register')}
        onLogin={handleCustomerLogin}
      />
    )
  }

  if (authPage === 'register') {
    return (
      <Register
        onClose={() => setAuthPage(null)}
        onLogin={() => setAuthPage('login')}
      />
    )
  }

  if (showMyOrders && customerToken && customer) {
    return (
      <MyOrders
        key={customer.id}
        token={customerToken}
        customer={customer}
        onClose={() => {
          setShowMyOrders(false)
          setRefreshKey(key => key + 1)
          window.scrollTo(0, 0)
        }}
      />
    )
  }

  if (showCheckout && customerToken && customer) {
    return (
      <Checkout
        key={customer.id}
        token={customerToken}
        customer={customer}
        onClose={() => {
          setShowCheckout(false)
          setShowCart(true)
          setRefreshKey(key => key + 1)
        }}
        onCartChange={setCartCount}
        onOrders={openMyOrders}
      />
    )
  }

  if (showCart && customerToken && customer) {
    return (
      <Cart
        key={customer.id}
        token={customerToken}
        onClose={() => {
          setShowCart(false)
          setCartMessage('')
          setCartError('')
        }}
        onCartChange={setCartCount}
        onCheckout={() => {
          setShowCart(false)
          setShowMyOrders(false)
          setShowCheckout(true)
        }}
      />
    )
  }

  if (showSellerDashboard) {
    return (
      <SellerDashboard
        onClose={() => setShowSellerDashboard(false)}
      />
    )
  }

  if (selectedProductId !== null) {
    if (detailLoading) {
      return (
        <main className="detail-site">
          <p className="detail-loading">
            Loading product...
          </p>
        </main>
      )
    }

    if (detailError || !selectedProduct) {
      return (
        <main className="detail-site">
          <button
            className="detail-back"
            onClick={closeProductDetails}
          >
            ← Back to products
          </button>

          <p>{detailError || 'Loading product...'}</p>

          {detailError && (
            <button
              className="detail-back"
              onClick={() => {
                const id = selectedProductId
                setSelectedProductId(null)
                setTimeout(() => setSelectedProductId(id), 0)
              }}
            >
              Try again
            </button>
          )}
        </main>
      )
    }



    return (
      <main className="detail-site">
        <div className="detail-announcement">
          DISCOVER MORE FROM OUR INDEPENDENT STORES
        </div>

        <header className="detail-header">
          <button
            className="detail-logo"
            onClick={closeProductDetails}
          >
            vendora<span>.</span>
          </button>

          <nav>
            <button onClick={closeProductDetails}>Home</button>
            <button onClick={closeProductDetails}>Shop</button>
            <button>Collections</button>
            <button>About</button>
          </nav>

          <div className="detail-header-actions">
            <button aria-label="Search">
              <Search size={19} />
            </button>

            <button aria-label="Favorites">
              <Heart size={19} />
            </button>

            <button
              aria-label="Shopping bag"
              onClick={openCart}
            >
              <ShoppingBag size={19} />
              {cartCount > 0 && <span>{cartCount}</span>}
            </button>
          </div>
        </header>

        <section className="detail-content">
          <button
            className="detail-back"
            onClick={closeProductDetails}
          >
            ← Back to products
          </button>

          <div className="detail-product-grid">
            <div className="detail-gallery">
              <div className="detail-thumbnails">
                <div className="detail-thumb">
                  <ProductImage product={selectedProduct} />
                </div>
              </div>

              <div className="detail-main-image">
                <ProductImage
                  product={selectedProduct}
                  loading="eager"
                  showLabel
                />
              </div>
            </div>

            <div className="detail-product-info">
              <p className="detail-category">
                {selectedProduct.category || 'CURATED COLLECTION'}
              </p>

              <h1>{selectedProduct.title}</h1>

              <p className="detail-store">
                Sold by {' '}
                {selectedProduct.store_id ? (
                  <button
                    type="button"
                    className="store-link"
                    onClick={() => chooseStore({
                      id: selectedProduct.store_id,
                      name: selectedProduct.store_name,
                      currency: selectedProduct.currency
                    }, true)}
                  >
                    {selectedProduct.store_name || 'View store'}
                  </button>
                ) : 'Vendora Marketplace'}
              </p>

              <div className="detail-price">
                {formatPrice(selectedProduct.price, selectedProduct.currency)}
              </div>

              <div className="detail-line"></div>

              <p className="detail-stock">
                {Number(selectedProduct.stock_qty) > 0
                  ? '● In stock'
                  : 'Currently unavailable'}
              </p>

              <p className="detail-sku">
                SKU: {selectedProduct.sku || 'N/A'}
              </p>

              <p className="detail-quantity">
                Available quantity: {selectedProduct.stock_qty ?? 0}
              </p>

              <div className="detail-buttons">
                <button
                  className="detail-add-button"
                  onClick={() => addToCart(selectedProduct.id)}
                  disabled={
                    cartLoading ||
                    Number(selectedProduct.stock_qty) <= 0
                  }
                >
                  {cartLoading ? 'ADDING TO BAG...' : 'ADD TO BAG'}
                </button>

                <button
                  className="detail-wishlist-button"
                  onClick={() => toggleFavorite(selectedProduct.id)}
                  aria-label="Add to wishlist"
                >
                  <Heart
                    size={20}
                    fill={
                      favorites.includes(selectedProduct.id)
                        ? 'currentColor'
                        : 'none'
                    }
                  />
                </button>
              </div>

              {cartMessage && (
                <div
                  className="cart-feedback success"
                  role="status"
                >
                  <span>{cartMessage}</span>

                  <button onClick={openCart}>
                    View bag
                    <ArrowUpRight size={15} />
                  </button>
                </div>
              )}

              {cartError && (
                <div
                  className="cart-feedback error"
                  role="alert"
                >
                  {cartError}
                </div>
              )}

              <div className="detail-services">
                <div>
                  <Package size={20} />
                  <span>Carefully packed<br />for delivery</span>
                </div>

                <div>
                  <Store size={20} />
                  <span>Independent<br />marketplace seller</span>
                </div>

                <div>
                  <RefreshCw size={20} />
                  <span>Customer support<br />when you need it</span>
                </div>
              </div>
            </div>
          </div>

          <section className="detail-lower">
            <div className="detail-tabs">
              {[
                'Description',
                'Specifications',
                'Shipping & Returns'
              ].map(tab => (
                <button
                  className={detailTab === tab ? 'active' : ''}
                  key={tab}
                  onClick={() => setDetailTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="detail-tab-content">
              {detailTab === 'Description' && (
                <p>
                  Discover {selectedProduct.title}, thoughtfully presented by{' '}
                  {selectedProduct.store_name || 'our marketplace seller'}.
                  Explore the details and add this item to your bag when you
                  are ready.
                </p>
              )}

              {detailTab === 'Specifications' && (
                <p>
                  Category: {selectedProduct.category || 'Not specified'}
                  <br />
                  SKU: {selectedProduct.sku || 'N/A'}
                  <br />
                  Availability: {Number(selectedProduct.stock_qty) > 0
                    ? 'In stock'
                    : 'Out of stock'}
                </p>
              )}

              {detailTab === 'Shipping & Returns' && (
                <p>
                  Shipping and return arrangements are provided by the
                  marketplace seller. Please contact the seller for details
                  before placing your order.
                </p>
              )}
            </div>
          </section>
        </section>
      </main>
    )
  }

  return (
    <main className="app">
      <div className="announcement">
        <Sparkles size={14} />
        <span>A curated world of shopping, made for you.</span>
        <ArrowUpRight size={14} />
      </div>

      <header className="navbar">
        <a
          className="brand"
          href="#home"
          aria-label="Vendora home"
        >
          <span className="brand-mark">V</span>

          <span>
            vendora<span className="brand-dot">.</span>
          </span>
        </a>

        <nav className={menuOpen ? 'nav-links open' : 'nav-links'}>
          <a
            className="active"
            href="#home"
            onClick={() => setMenuOpen(false)}
          >
            Home
          </a>

          <a
            href="#shop"
            onClick={() => setMenuOpen(false)}
          >
            Shop
          </a>

          <a
            href="#collections"
            onClick={() => setMenuOpen(false)}
          >
            Collections
          </a>

          <a
            href="#about"
            onClick={() => setMenuOpen(false)}
          >
            About
          </a>
        </nav>

        <div className="nav-actions">
          <button
            className="icon-button search-nav"
            aria-label="Search"
            onClick={() =>
              document.getElementById('product-search')?.focus()
            }
          >
            <Search size={19} />
          </button>

          <div className="account-wrapper">
            <button
              className="icon-button"
              aria-label="My account"
              aria-expanded={accountMenuOpen}
              onClick={() => setAccountMenuOpen(open => !open)}
            >
              <UserRound size={19} />
            </button>

            {accountMenuOpen && (
              <div className="account-dropdown">
                {customer ? (
                  <>
                    <div className="account-greeting">
                      Welcome, {customer.first_name}
                    </div>

                    <button onClick={openMyOrders}>
                      My Orders
                    </button>

                    <button onClick={handleCustomerLogout}>
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setAuthPage('login')
                        setAccountMenuOpen(false)
                      }}
                    >
                      Sign in
                    </button>

                    <button
                      onClick={() => {
                        setAuthPage('register')
                        setAccountMenuOpen(false)
                      }}
                    >
                      Create an account
                    </button>
                  </>
                )}

                <div className="account-divider" />

                <button
                  onClick={() => {
                    setShowSellerDashboard(true)
                    setShowAdminLogin(false)
                    setShowAdminDashboard(false)
                    setAccountMenuOpen(false)
                  }}
                >
                  Seller Dashboard
                </button>

                <button onClick={openAdminDashboard}>
                  Admin Dashboard
                </button>
              </div>
            )}
          </div>

          <button
            className="bag-button"
            aria-label="Shopping bag"
            onClick={openCart}
          >
            <ShoppingBag size={18} />
            <span>Bag</span>
            <span className="bag-count">{cartCount}</span>
          </button>
        </div>

        <button
          className="mobile-menu"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
        >
          {menuOpen ? <X size={23} /> : <Menu size={23} />}
        </button>
      </header>

      <section className="hero" id="home">
        <div className="hero-content">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            THE ART OF DISCOVERING
          </div>

          <h1>
            Find your next<span> favorite thing.</span>
          </h1>

          <p className="hero-description">
            Discover a world of thoughtfully selected products, unique finds,
            and everyday essentials — all in one place.
          </p>

          <div className="hero-buttons">
            <a href="#shop" className="primary-button">
              Explore collection <ArrowRight size={17} />
            </a>

            <a href="#about" className="text-button">
              Discover Vendora <ArrowUpRight size={16} />
            </a>
          </div>

          <div className="hero-trust">
            <div className="trust-icon">
              <Package size={18} />
            </div>

            <div>
              <strong>One destination.</strong>
              <span>Endless discoveries.</span>
            </div>
          </div>
        </div>

        <div className="hero-art">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-glow" />

          <div className="art-card art-card-back">
            <span className="art-label">THE DETAILS</span>

            <div className="art-lines">
              <i /><i /><i />
            </div>
          </div>

          <div className="art-card art-card-main">
            <div className="art-monogram">V.</div>

            <span className="art-main-caption">
              A WORLD OF GOOD FINDS
            </span>
          </div>

          <div className="art-number">01 — 04</div>
        </div>

        <div className="hero-bottom">
          <span>DISCOVER MORE</span>
          <span className="scroll-line" />
          <span>SCROLL TO EXPLORE</span>
        </div>
      </section>

      <section className="benefits" id="collections">
        <div className="benefit">
          <span className="benefit-icon">
            <Sparkles size={19} />
          </span>

          <div>
            <strong>Curated finds</strong>
            <span>Products worth discovering</span>
          </div>
        </div>

        <div className="benefit">
          <span className="benefit-icon">
            <Store size={19} />
          </span>

          <div>
            <strong>Multiple stores</strong>
            <span>More choice, one destination</span>
          </div>
        </div>

        <div className="benefit">
          <span className="benefit-icon">
            <Heart size={19} />
          </span>

          <div>
            <strong>Made for you</strong>
            <span>A shopping experience to love</span>
          </div>
        </div>
      </section>

      <section className="shop-section" id="shop">
        <div className="section-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-line" />
              THE VENDORA EDIT
            </div>

            <h2>
              Explore the <em>collection.</em>
            </h2>

            <p>
              {selectedStore
                ? `Browsing ${selectedStore.name}`
                : 'Good finds are closer than you think.'}
            </p>
          </div>

          <div className="product-total">
            <strong>{products.length}</strong>
            <span>PRODUCTS<br />DISCOVERED</span>
          </div>
        </div>

        <div className="shop-toolbar">
          <div className="category-list">
            {categories.map(category => (
              <button
                key={category}
                className={
                  activeCategory === category
                    ? 'category-chip selected'
                    : 'category-chip'
                }
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="search-box">
            <Search size={18} />

            <input
              id="product-search"
              type="search"
              placeholder="Search products..."
              value={search}
              onChange={event => {
                setSearch(event.target.value)
                setActiveCategory('All')
              }}
            />


            <StoreBrowser
              selectedStore={selectedStore}
              onSelect={chooseStore}
            />
          </div>
        </div>

        {loading ? (
          <div className="state-message">
            <RefreshCw className="spin" size={24} />
            <p>Finding something wonderful...</p>
          </div>
        ) : error ? (
          <div className="state-message error-message">
            <Package size={30} />

            <p>{error}</p>

            <button
              onClick={() => setRefreshKey(key => key + 1)}
            >
              Try again
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="state-message">
            <Search size={28} />
            <p>No products found. Try another search.</p>
          </div>
        ) : (
          <div className="product-grid">
            {filteredProducts.map((product, index) => (
              <article
                className="product-card"
                key={product.id}
              >
                <div
                  className={`product-visual visual-${index % 4}`}
                >
                  <span className="product-category">
                    {product.category || 'Discover'}
                  </span>

                  <button
                    className={
                      favorites.includes(product.id)
                        ? 'favorite-button favorited'
                        : 'favorite-button'
                    }
                    onClick={() => toggleFavorite(product.id)}
                    aria-label="Add to favorites"
                  >
                    <Heart
                      size={18}
                      fill={
                        favorites.includes(product.id)
                          ? 'currentColor'
                          : 'none'
                      }
                    />
                  </button>

                  <ProductImage
                    product={product}
                    className="product-image"
                    showLabel
                  />

                  <span className="visual-index">
                    V / {String(index + 1).padStart(2, '0')}
                  </span>
                </div>

                <div className="product-info">
                  <div className="product-store">
                    {product.store_id ? (
                      <button
                        type="button"
                        className="store-link"
                        onClick={() => chooseStore({
                          id: product.store_id,
                          name: product.store_name,
                          currency: product.currency
                        }, true)}
                      >
                        {product.store_name || 'View store'}
                      </button>
                    ) : 'VENDORA MARKETPLACE'}
                  </div>

                  <h3>{product.title}</h3>

                  <div className="product-bottom">
                    <strong>
                      {formatPrice(product.price, product.currency)}
                    </strong>

                    <button
                      className="add-button"
                      aria-label={`View ${product.title}`}
                      onClick={() =>
                        setSelectedProductId(product.id)
                      }
                    >
                      <ArrowUpRight size={18} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && filteredProducts.length > 0 && (
          <div className="view-all-wrap">
            <span>
              SHOWING {filteredProducts.length} PRODUCTS
            </span>

            <button
              className="view-all-button"
              onClick={() => {
                chooseStore(null)
              }}
            >
              Clear filters <ArrowRight size={16} />
            </button>
          </div>
        )}
      </section>

      <section className="about-section" id="about">
        <div className="about-mark">V.</div>

        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" />
            MORE THAN A MARKETPLACE
          </div>

          <h2>
            Discover something<br /><em>different.</em>
          </h2>

          <p>
            Vendora brings stores and shoppers together in one seamless place.
            Explore, discover, and find the things that make everyday life a
            little more special.
          </p>
        </div>

        <a href="#shop" className="about-link">
          Explore Vendora <ArrowUpRight size={17} />
        </a>
      </section>

      <footer className="footer">
        <a
          className="brand footer-brand"
          href="#home"
        >
          <span className="brand-mark">V</span>

          <span>
            vendora<span className="brand-dot">.</span>
          </span>
        </a>

        <span>DISCOVER MORE. LIVE BETTER.</span>
        <span>© 2026 VENDORA</span>
      </footer>
    </main>
  )
}

export default App