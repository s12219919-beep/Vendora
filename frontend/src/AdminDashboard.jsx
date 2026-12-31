import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  Users,
  Store,
  Package,
  ShoppingBag,
  CreditCard,
  Building2,
  LogOut,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  Layers,
  Wallet,
  Globe,
  ShieldCheck,
  ArrowLeft
} from 'lucide-react'
import './App.css'
import './AdminDashboard.css'
import AdminSellers from './AdminSellers'
import { UsersRound as SellerAccountsIcon } from 'lucide-react'

const sections = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutDashboard
  },
  {
    id: 'customers',
    label: 'Customers',
    icon: Users
  },
  {
  id: 'sellers',
  label: 'Sellers',
  icon: SellerAccountsIcon
},
  {
    id: 'stores',
    label: 'Stores',
    icon: Store
  },
  {
    id: 'products',
    label: 'Products',
    icon: Package
  },
  {
    id: 'orders',
    label: 'Orders',
    icon: ShoppingBag
  },
  {
    id: 'payments',
    label: 'Payments',
    icon: CreditCard
  }
]

const sectionDescriptions = {
  overview: 'Monitor the performance of your marketplace.',
  customers: 'Explore registered customer accounts.',
  stores: 'Browse stores across your marketplace.',
  products: 'Monitor products, availability and inventory.',
  orders: 'Review customer orders across all stores.',
  payments: 'Monitor payment records and transactions.'
}

const statusLabels = {
  pending: 'Pending',
  paid: 'Paid',
  fulfilled: 'Fulfilled',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
  authorized: 'Authorized',
  captured: 'Captured',
  failed: 'Failed',
  active: 'Active',
  inactive: 'Inactive',
  out_of_stock: 'Out of stock'
}

const providerLabels = {
  card: 'Card',
  paypal: 'PayPal',
  wallet: 'Digital Wallet',
  cod: 'Cash on Delivery',
  bank_transfer: 'Bank Transfer'
}

const statusFilters = {
  products: [
    'active',
    'inactive',
    'out_of_stock'
  ],
  orders: [
    'pending',
    'paid',
    'fulfilled',
    'shipped',
    'delivered',
    'cancelled',
    'refunded'
  ],
  payments: [
    'authorized',
    'captured',
    'failed',
    'refunded'
  ]
}

const formatNumber = value => {
  return new Intl.NumberFormat('en-US').format(
    Number(value || 0)
  )
}

const formatPrice = (value, currency) => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(Number(value || 0))
  } catch {
    return `${formatNumber(value)} ${currency || ''}`
  }
}

const formatDate = value => {
  if (!value) return '—'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '—'
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(date)
}

function StatusBadge({ status }) {
  return (
    <span className={`admin-status ${status}`}>
      <span className="admin-status-dot" />
      {statusLabels[status] || status}
    </span>
  )
}

function StatCard({ icon: Icon, label, value, description }) {
  return (
    <article className="admin-stat-card">
      <div className="admin-stat-top">
        <div className="admin-stat-icon">
          <Icon size={22} />
        </div>

        <ArrowUpRight
          size={17}
          className="admin-stat-arrow"
        />
      </div>

      <span className="admin-stat-label">
        {label}
      </span>

      <strong className="admin-stat-value">
        {formatNumber(value)}
      </strong>

      <p>{description}</p>
    </article>
  )
}

function AdminDashboard({ token, admin, onLogout, onClose }) {
  const [dataFreshness, setDataFreshness] =
    useState(null)

  const [activeSection, setActiveSection] =
    useState('overview')

  const [sidebarOpen, setSidebarOpen] =
    useState(false)

  const [dashboard, setDashboard] =
    useState(null)

  const [records, setRecords] =
    useState([])

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  const [sessionExpired, setSessionExpired] =
    useState(false)

  const [searchInput, setSearchInput] =
    useState('')

  const [search, setSearch] =
    useState('')

  const [status, setStatus] =
    useState('all')

  const [page, setPage] =
    useState(1)

  const [limit, setLimit] =
    useState(20)

  const [refreshKey, setRefreshKey] =
    useState(0)

  const [pagination, setPagination] =
    useState({
      page: 1,
      limit: 20,
      total: 0,
      total_pages: 0
    })

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1)
      setSearch(searchInput.trim())
    }, 400)

    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    const controller = new AbortController()

    const loadData = async () => {
  if (activeSection === 'sellers') {
    setLoading(false)
    setError('')
    setSessionExpired(false)
    return
  }

  setLoading(true)
  setError('')
  setSessionExpired(false)

      try {
        let url = '/api/admin/stats'

        if (activeSection !== 'overview') {
          const params = new URLSearchParams({
            page: String(page),
            limit: String(limit)
          })

          if (search) {
            params.set('search', search)
          }

          if (status !== 'all') {
            params.set('status', status)
          }

          url =
            `/api/admin/${activeSection}?${params}`
        }

        const response = await fetch(url, {
          headers: {
            Authorization: `Bearer ${token}`
          },
          signal: controller.signal
        })

        if (controller.signal.aborted) {
          return
        }

        if (
          response.status === 401 ||
          response.status === 403
        ) {
          setSessionExpired(true)

          throw new Error(
            'Your session has expired or access is unavailable.'
          )
        }

        const data = await response.json()

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || 'Failed to retrieve data.'
          )
        }

        if (controller.signal.aborted) {
          return
        }

        const asOf = response.headers.get('X-Data-As-Of')

        setDataFreshness(
          asOf
            ? {
                section: activeSection,
                asOf
              }
            : null
        )

        if (activeSection === 'overview') {
          setDashboard(data)
        } else {
          setRecords(data[activeSection] || [])

          setPagination(
            data.pagination || {
              page,
              limit,
              total: 0,
              total_pages: 0
            }
          )
        }
      } catch (err) {
        if (
          err.name !== 'AbortError' &&
          !controller.signal.aborted
        ) {
          setError(err.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadData()

    return () => controller.abort()
  }, [
    token,
    activeSection,
    page,
    limit,
    search,
    status,
    refreshKey
  ])

  const navigateTo = section => {
    if (section === activeSection) {
      setSidebarOpen(false)
      return
    }

    setLoading(true)
    setActiveSection(section)
    setPage(1)
    setSearch('')
    setSearchInput('')
    setStatus('all')
    setRecords([])
    setError('')
    setSidebarOpen(false)

    setPagination({
      page: 1,
      limit,
      total: 0,
      total_pages: 0
    })

    window.scrollTo(0, 0)
  }

  const refreshData = () => {
    setRefreshKey(previous => previous + 1)
  }

  const currentSection = sections.find(
    section => section.id === activeSection
  )

  const CurrentIcon =
    currentSection?.icon || LayoutDashboard

  const stats = dashboard?.stats || {}

  const statCards = [
    {
      icon: Building2,
      label: 'Total tenants',
      value: stats.total_tenants,
      description: 'Marketplace tenants'
    },
    {
      icon: Store,
      label: 'Total stores',
      value: stats.total_stores,
      description: 'Stores across the platform'
    },
    {
      icon: Package,
      label: 'Total products',
      value: stats.total_products,
      description: `${formatNumber(
        stats.active_products
      )} active products`
    },
    {
      icon: Users,
      label: 'Customer records',
      value: stats.total_customers,
      description: 'Customers across all stores'
    },
    {
      icon: Users,
      label: 'Registered accounts',
      value: stats.registered_customers,
      description: 'Marketplace customer accounts'
    },
    {
      icon: ShoppingBag,
      label: 'Total orders',
      value: stats.total_orders,
      description: 'Orders across all stores'
    },
    {
      icon: CreditCard,
      label: 'Total payments',
      value: stats.total_payments,
      description: 'Recorded payment transactions'
    },
    {
      icon: AlertCircle,
      label: 'Out of stock',
      value: stats.out_of_stock_products,
      description: 'Products requiring attention'
    }
  ]

  const tableColumns = {
    customers: [
      'ID',
      'Customer',
      'Email',
      'Orders',
      'Registered'
    ],
    stores: [
      'ID',
      'Store',
      'Tenant',
      'Currency',
      'Products',
      'Created'
    ],
    products: [
      'Product',
      'SKU',
      'Store',
      'Category',
      'Price',
      'Stock',
      'Status'
    ],
    orders: [
      'Order number',
      'Customer',
      'Store',
      'Total',
      'Items',
      'Status',
      'Date'
    ],
    payments: [
      'Payment ID',
      'Order number',
      'Provider',
      'Amount',
      'Status',
      'Date'
    ]
  }

  const renderTableRow = record => {
    if (activeSection === 'customers') {
      return (
        <tr key={record.id}>
          <td>#{record.id}</td>

          <td>
            <div className="admin-person-cell">
              <span className="admin-person-avatar">
                {record.first_name
                  ?.charAt(0)
                  ?.toUpperCase() || 'V'}
              </span>

              <strong>
                {record.first_name} {record.last_name}
              </strong>
            </div>
          </td>

          <td>{record.email}</td>

          <td>
            {formatNumber(record.order_count)}
          </td>

          <td>
            {formatDate(record.created_at)}
          </td>
        </tr>
      )
    }

    if (activeSection === 'stores') {
      return (
        <tr key={record.id}>
          <td>#{record.id}</td>

          <td>
            <div className="admin-table-text">
              <strong>{record.name}</strong>
              <span>{record.slug}</span>
            </div>
          </td>

          <td>#{record.tenant_id}</td>

          <td>
            <span className="admin-currency">
              {record.currency}
            </span>
          </td>

          <td>
            {formatNumber(record.product_count)}
          </td>

          <td>
            {formatDate(record.created_at)}
          </td>
        </tr>
      )
    }

    if (activeSection === 'products') {
      return (
        <tr key={record.id}>
          <td>
            <div className="admin-product-cell">
              <div className="admin-product-image">
                {record.image_url ? (
                  <img
                    src={record.image_url}
                    alt={record.title}
                  />
                ) : (
                  <span>
                    {record.title
                      ?.charAt(0)
                      ?.toUpperCase() || 'V'}
                  </span>
                )}
              </div>

              <strong>{record.title}</strong>
            </div>
          </td>

          <td>{record.sku}</td>
          <td>{record.store_name}</td>
          <td>{record.category}</td>

          <td className="admin-price">
            {formatPrice(
              record.price,
              record.currency
            )}
          </td>

          <td>
            <span
              className={
                Number(record.stock_qty) === 0
                  ? 'admin-stock-empty'
                  : 'admin-stock'
              }
            >
              {formatNumber(record.stock_qty)}
            </span>
          </td>

          <td>
            <StatusBadge
              status={
                Number(record.is_active) === 1
                  ? 'active'
                  : 'inactive'
              }
            />
          </td>
        </tr>
      )
    }

    if (activeSection === 'orders') {
      return (
        <tr key={record.id}>
          <td>
            <strong className="admin-order-number">
              {record.order_number}
            </strong>
          </td>

          <td>
            <div className="admin-table-text">
              <strong>
                {record.customer_name}
              </strong>

              <span>
                {record.customer_email}
              </span>
            </div>
          </td>

          <td>{record.store_name}</td>

          <td className="admin-price">
            {formatPrice(
              record.total,
              record.currency
            )}
          </td>

          <td>
            {formatNumber(record.item_count)}
          </td>

          <td>
            <StatusBadge status={record.status} />
          </td>

          <td>
            {formatDate(record.created_at)}
          </td>
        </tr>
      )
    }

    if (activeSection === 'payments') {
      return (
        <tr key={record.id}>
          <td>
            <strong>#{record.id}</strong>
          </td>

          <td>
            <div className="admin-table-text">
              <strong>
                {record.order_number}
              </strong>

              <span>
                {record.provider_ref || '—'}
              </span>
            </div>
          </td>

          <td>
            {providerLabels[record.provider] ||
              record.provider}
          </td>

          <td className="admin-price">
            {formatPrice(
              record.amount,
              record.currency
            )}
          </td>

          <td>
            <StatusBadge status={record.status} />
          </td>

          <td>
            {formatDate(record.created_at)}
          </td>
        </tr>
      )
    }

    return null
  }

  return (
    <main className="admin-dashboard">
      {sidebarOpen && (
        <button
          className="admin-sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside
        className={
          sidebarOpen
            ? 'admin-sidebar open'
            : 'admin-sidebar'
        }
      >
        <div className="admin-sidebar-brand">
          <div className="admin-brand-mark">
            V.
          </div>

          <div>
            <strong>
              vendora<span>.</span>
            </strong>

            <small>ADMINISTRATION</small>
          </div>

          <button
            className="admin-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={21} />
          </button>
        </div>

        <div className="admin-sidebar-caption">
          WORKSPACE
        </div>

        <nav className="admin-navigation">
          {sections.map(section => {
            const Icon = section.icon

            return (
              <button
                key={section.id}
                className={
                  activeSection === section.id
                    ? 'admin-nav-item active'
                    : 'admin-nav-item'
                }
                onClick={() =>
                  navigateTo(section.id)
                }
              >
                <Icon size={19} />
                <span>{section.label}</span>

                {activeSection === section.id && (
                  <ChevronRight size={16} />
                )}
              </button>
            )
          })}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-sidebar-info">
            <ShieldCheck size={19} />

            <div>
              <strong>Administrator</strong>
              <span>Marketplace access</span>
            </div>
          </div>

          <button
            className="admin-sidebar-link"
            onClick={onClose || onLogout}
          >
            <Globe size={18} />
            Back to marketplace
          </button>

          <button
            className="admin-sidebar-link logout"
            onClick={onLogout}
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="admin-workspace">
        <header className="admin-topbar">
          <div className="admin-breadcrumb">
            <button
              className="admin-menu-toggle"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={23} />
            </button>

            <span>Administration</span>

            <ChevronRight size={15} />

            <strong>
              {currentSection?.label}
            </strong>
          </div>

          <div className="admin-topbar-account">
            <div className="admin-account-avatar">
              {admin?.first_name
                ?.charAt(0)
                ?.toUpperCase() || 'A'}
            </div>

            <div>
              <strong>
                {admin?.first_name} {admin?.last_name}
              </strong>

              <span>Administrator</span>
            </div>
          </div>
        </header>

        <section className="admin-main">
         <div
  className="admin-page-heading"
  style={
    activeSection === 'sellers'
      ? { display: 'none' }
      : undefined
  }
>
            <div>
              <div className="admin-eyebrow">
                <span />
                MARKETPLACE MANAGEMENT
              </div>

              <h1>
                {activeSection === 'overview'
                  ? (
                    <>
                      Dashboard <em>overview.</em>
                    </>
                  ) : (
                    <>
                      Manage <em>
                        {currentSection?.label.toLowerCase()}.
                      </em>
                    </>
                  )}
              </h1>

              <p>
                {sectionDescriptions[activeSection]}
              </p>

              {!loading &&
                !error &&
                dataFreshness?.section === activeSection &&
                dataFreshness.asOf && (
                  <small className="admin-data-freshness">
                    {activeSection === 'overview'
                      ? 'Statistics as of: '
                      : 'Record count as of: '}

                    {new Date(
                      dataFreshness.asOf
                    ).toLocaleString('en-GB', {
                      dateStyle: 'medium',
                      timeStyle: 'medium'
                    })}
                  </small>
                )}
            </div>

            <button
              className="admin-refresh-button"
              onClick={refreshData}
              disabled={loading || sessionExpired}
            >
              <RefreshCw
                size={17}
                className={loading ? 'spin' : ''}
              />

              Refresh data
            </button>
          </div>

          {error ? (
            <div
              className="admin-error-state"
              role="alert"
            >
              <AlertCircle size={32} />

              <h3>Unable to load data.</h3>

              <p>{error}</p>

              <button
                className="admin-primary-button"
                onClick={
                  sessionExpired
                    ? onLogout
                    : refreshData
                }
              >
                {sessionExpired
                  ? 'SIGN IN AGAIN'
                  : 'TRY AGAIN'}

                {sessionExpired
                  ? <ArrowLeft size={17} />
                  : <RefreshCw size={17} />}
              </button>
            </div>
          ) : loading ? (
            <div className="admin-loading-state">
              <RefreshCw
                size={34}
                className="spin"
              />

              <p>Loading marketplace data...</p>
            </div>
          ) : activeSection === 'sellers' ? (
  <AdminSellers token={token} />
) : activeSection === 'overview' ? (
            <>
              <div className="admin-stats-grid">
                {statCards.map(card => (
                  <StatCard
                    key={card.label}
                    {...card}
                  />
                ))}
              </div>

              <div className="admin-overview-grid">
                <section className="admin-panel">
                  <div className="admin-panel-heading">
                    <div>
                      <span>ORDER PERFORMANCE</span>

                      <h2>
                        Order <em>status.</em>
                      </h2>
                    </div>

                    <div className="admin-panel-icon">
                      <Layers size={22} />
                    </div>
                  </div>

                  <div className="admin-status-chart">
                    {(dashboard?.order_statuses || [])
                      .slice()
                      .sort(
                        (a, b) =>
                          Number(b.total) - Number(a.total)
                      )
                      .map(item => {
                        const percent =
                          Number(stats.total_orders) > 0
                            ? (
                                Number(item.total) /
                                Number(stats.total_orders)
                              ) * 100
                            : 0

                        return (
                          <div
                            className="admin-chart-item"
                            key={item.status}
                          >
                            <div className="admin-chart-label">
                              <StatusBadge
                                status={item.status}
                              />

                              <div>
                                <strong>
                                  {formatNumber(item.total)}
                                </strong>

                                <span>
                                  {percent.toFixed(1)}%
                                </span>
                              </div>
                            </div>

                            <div className="admin-chart-track">
                              <div
                                className={
                                  `admin-chart-fill ${item.status}`
                                }
                                style={{
                                  width: `${percent}%`
                                }}
                              />
                            </div>
                          </div>
                        )
                      })}
                  </div>
                </section>

                <section className="admin-panel">
                  <div className="admin-panel-heading">
                    <div>
                      <span>FINANCIAL OVERVIEW</span>

                      <h2>
                        Payment <em>activity.</em>
                      </h2>
                    </div>

                    <div className="admin-panel-icon">
                      <Wallet size={22} />
                    </div>
                  </div>

                  <div className="admin-payment-overview">
                    <article className="admin-payment-stat captured">
                      <CheckCircle2 size={24} />

                      <div>
                        <span>Captured payments</span>

                        <strong>
                          {formatNumber(
                            stats.captured_payments
                          )}
                        </strong>
                      </div>
                    </article>

                    <article className="admin-payment-stat failed">
                      <AlertCircle size={24} />

                      <div>
                        <span>Failed payments</span>

                        <strong>
                          {formatNumber(
                            stats.failed_payments
                          )}
                        </strong>
                      </div>
                    </article>

                    <article className="admin-payment-stat refunded">
                      <RefreshCw size={24} />

                      <div>
                        <span>Refunded payments</span>

                        <strong>
                          {formatNumber(
                            stats.refunded_payments
                          )}
                        </strong>
                      </div>
                    </article>

                    <article className="admin-payment-stat authorized">
                      <Clock size={24} />

                      <div>
                        <span>Authorized payments</span>

                        <strong>
                          {formatNumber(
                            Math.max(
                              0,
                              Number(stats.total_payments || 0) -
                              Number(stats.captured_payments || 0) -
                              Number(stats.failed_payments || 0) -
                              Number(stats.refunded_payments || 0)
                            )
                          )}
                        </strong>
                      </div>
                    </article>
                  </div>

                  <button
                    className="admin-text-button"
                    onClick={() => navigateTo('payments')}
                  >
                    View all payments
                    <ArrowUpRight size={17} />
                  </button>
                </section>
              </div>

              <section className="admin-panel admin-revenue-panel">
                <div className="admin-panel-heading">
                  <div>
                    <span>MARKETPLACE FINANCES</span>

                    <h2>
                      Revenue by <em>currency.</em>
                    </h2>

                    <p>
                      Captured payment amounts,
                      grouped by currency.
                    </p>
                  </div>

                  <div className="admin-panel-icon">
                    <CreditCard size={22} />
                  </div>
                </div>

                <div className="admin-revenue-grid">
                  {(dashboard?.revenue || []).map(item => (
                    <article
                      className="admin-revenue-card"
                      key={item.currency}
                    >
                      <div className="admin-revenue-top">
                        <span className="admin-currency">
                          {item.currency}
                        </span>

                        <ArrowUpRight size={15} />
                      </div>

                      <strong>
                        {formatPrice(
                          item.total,
                          item.currency
                        )}
                      </strong>

                      <span className="admin-revenue-count">
                        {formatNumber(item.payment_count)}
                        {' '}payments
                      </span>
                    </article>
                  ))}
                </div>
              </section>

              <section className="admin-panel admin-recent-panel">
                <div className="admin-panel-heading">
                  <div>
                    <span>MARKETPLACE ACTIVITY</span>

                    <h2>
                      Recent <em>orders.</em>
                    </h2>
                  </div>

                  <button
                    className="admin-text-button"
                    onClick={() => navigateTo('orders')}
                  >
                    View all orders
                    <ArrowUpRight size={17} />
                  </button>
                </div>

                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Order number</th>
                        <th>Store</th>
                        <th>Total</th>
                        <th>Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>

                    <tbody>
                      {(dashboard?.recent_orders || [])
                        .map(order => (
                          <tr key={order.id}>
                            <td>
                              <strong className="admin-order-number">
                                {order.order_number}
                              </strong>
                            </td>

                            <td>{order.store_name}</td>

                            <td className="admin-price">
                              {formatPrice(
                                order.total,
                                order.currency
                              )}
                            </td>

                            <td>
                              <StatusBadge
                                status={order.status}
                              />
                            </td>

                            <td>
                              {formatDate(order.created_at)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {dashboard?.recent_orders?.length === 0 && (
                  <div className="admin-empty-state">
                    <ShoppingBag size={36} />
                    <p>No recent orders found.</p>
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="admin-panel admin-records-panel">
              <div className="admin-panel-heading">
                <div>
                  <span>MARKETPLACE DIRECTORY</span>

                  <h2>
                    {currentSection?.label}
                    <em>.</em>
                  </h2>

                  <p>
                    {formatNumber(pagination.total)}
                    {' '}records found
                  </p>
                </div>

                <div className="admin-panel-icon">
                  <CurrentIcon size={24} />
                </div>
              </div>

              <div className="admin-table-toolbar">
                <label className="admin-search">
                  <Search size={18} />

                  <input
                    type="search"
                    value={searchInput}
                    onChange={event => {
                      setSearchInput(event.target.value)
                    }}
                    placeholder={
                      activeSection === 'orders'
                        ? 'Search or =order number'
                        : activeSection === 'payments'
                          ? 'Search or =payment reference'
                          : `Search ${activeSection}...`
                    }
                    title={
                      activeSection === 'orders'
                        ? 'Use = followed by an exact order number for indexed search'
                        : activeSection === 'payments'
                          ? 'Use = followed by an exact payment reference for indexed search'
                          : undefined
                    }
                  />
                </label>

                {statusFilters[activeSection] && (
                  <select
                    className="admin-filter-select"
                    aria-label="Filter by status"
                    value={status}
                    onChange={event => {
                      setStatus(event.target.value)
                      setPage(1)
                    }}
                  >
                    <option value="all">
                      All statuses
                    </option>

                    {statusFilters[activeSection].map(
                      item => (
                        <option
                          key={item}
                          value={item}
                        >
                          {statusLabels[item]}
                        </option>
                      )
                    )}
                  </select>
                )}

                <select
                  className="admin-filter-select"
                  aria-label="Records per page"
                  value={limit}
                  onChange={event => {
                    setLimit(
                      Number(event.target.value)
                    )
                    setPage(1)
                  }}
                >
                  <option value={10}>10 per page</option>
                  <option value={20}>20 per page</option>
                  <option value={50}>50 per page</option>
                  <option value={100}>100 per page</option>
                </select>
              </div>

              {records.length === 0 ? (
                <div className="admin-empty-state">
                  <CurrentIcon size={40} />

                  <h3>No records found.</h3>

                  <p>
                    Try changing your search or filters.
                  </p>

                  <button
                    className="admin-primary-button"
                    onClick={() => {
                      setSearchInput('')
                      setSearch('')
                      setStatus('all')
                      setPage(1)
                    }}
                  >
                    CLEAR FILTERS
                  </button>
                </div>
              ) : (
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        {tableColumns[activeSection].map(
                          column => (
                            <th key={column}>
                              {column}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>

                    <tbody>
                      {records.map(renderTableRow)}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="admin-pagination">
                <p>
                  Showing{' '}

                  <strong>
                    {records.length > 0
                      ? formatNumber(
                          (page - 1) * limit + 1
                        )
                      : '0'}
                  </strong>

                  {' '}–{' '}

                  <strong>
                    {records.length > 0
                      ? formatNumber(
                          (page - 1) * limit +
                          records.length
                        )
                      : '0'}
                  </strong>

                  {' '}of{' '}

                  <strong>
                    {formatNumber(pagination.total)}
                  </strong>

                  {' '}records
                </p>

                <div className="admin-pagination-controls">
                  <button
                    onClick={() =>
                      setPage(previous =>
                        Math.max(1, previous - 1)
                      )
                    }
                    disabled={page <= 1 || loading}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  <span>
                    Page {formatNumber(page)}
                    {' '}of{' '}
                    {formatNumber(
                      Math.max(
                        1,
                        pagination.total_pages
                      )
                    )}
                  </span>

                  <button
                    onClick={() =>
                      setPage(previous => previous + 1)
                    }
                    disabled={
                      page >= pagination.total_pages ||
                      loading
                    }
                    aria-label="Next page"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </section>
          )}
        </section>

        <footer className="admin-footer">
          <span>© 2026 VENDORA</span>
          <span>Marketplace Administration</span>
        </footer>
      </div>
    </main>
  )
}

export default AdminDashboard