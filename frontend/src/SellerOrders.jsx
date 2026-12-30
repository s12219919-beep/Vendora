import { useEffect, useRef, useState } from 'react'
import {
  Search,
  RefreshCw,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  X,
  Package,
  Truck,
  CheckCircle,
  CreditCard,
  MapPin,
  User
} from 'lucide-react'
import './SellerOrders.css'

const API = '/api/seller'

const statuses = [
  'all',
  'pending',
  'paid',
  'fulfilled',
  'shipped',
  'delivered',
  'cancelled',
  'refunded'
]

const nextStatuses = {
  paid: 'fulfilled',
  fulfilled: 'shipped',
  shipped: 'delivered'
}

const actionLabels = {
  paid: 'Mark as fulfilled',
  fulfilled: 'Mark as shipped',
  shipped: 'Mark as delivered'
}

const formatStatus = value =>
  String(value || '')
    .replaceAll('_', ' ')
    .replace(/^./, char => char.toUpperCase())

const formatPrice = (value, currency) => {
  const number = Number(value)

  if (!Number.isFinite(number)) return '—'

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(number)
  } catch {
    return `${number.toFixed(2)} ${currency || ''}`
  }
}

const formatDate = value => {
  if (!value) return '—'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return '—'

  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const request = async (token, path, options = {}) => {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers
    }
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok || !data.success) {
    const error = new Error(
      data.message || 'Something went wrong'
    )

    error.status = response.status

    throw error
  }

  return data
}

function StatusBadge({ status }) {
  return (
    <span className={`seller-order-status ${status}`}>
      {formatStatus(status)}
    </span>
  )
}

function SellerOrders({ token }) {
  const [orders, setOrders] = useState([])
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [pagination, setPagination] = useState({
    total: 0,
    total_pages: 0
  })

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const [selectedId, setSelectedId] = useState(null)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [updating, setUpdating] = useState(false)

  const updateLock = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 400)

    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()

    const loadOrders = async () => {
      setLoading(true)
      setError('')

      try {
        const params = new URLSearchParams({
          search: debouncedSearch,
          status,
          page: String(page),
          limit: String(limit)
        })

        const data = await request(
          token,
          `/orders?${params}`,
          { signal: controller.signal }
        )

        if (controller.signal.aborted) return

        const totalPages = data.pagination.total_pages

        if (page > Math.max(1, totalPages)) {
          setPage(Math.max(1, totalPages))
          return
        }

        setOrders(data.orders || [])
        setPagination(data.pagination)

      } catch (err) {
        if (controller.signal.aborted) return

        setError(err.message)
        setOrders([])

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadOrders()

    return () => controller.abort()
  }, [
    token,
    debouncedSearch,
    status,
    page,
    limit,
    refreshKey
  ])

  useEffect(() => {
    if (!selectedId) return

    const controller = new AbortController()

    const loadDetails = async () => {
      setDetailLoading(true)
      setDetailError('')

      try {
        const data = await request(
          token,
          `/orders/${selectedId}`,
          { signal: controller.signal }
        )

        if (!controller.signal.aborted) {
          setSelectedOrder(data.order)
        }

      } catch (err) {
        if (controller.signal.aborted) return

        setDetailError(err.message)
        setSelectedOrder(null)

      } finally {
        if (!controller.signal.aborted) {
          setDetailLoading(false)
        }
      }
    }

    loadDetails()

    return () => controller.abort()
  }, [token, selectedId, refreshKey])

  const openOrder = id => {
    setSelectedOrder(null)
    setSelectedId(id)
    setDetailError('')
    setDetailLoading(true)
    setSuccess('')
  }

  const closeOrder = () => {
    if (updateLock.current) return

    setSelectedId(null)
    setSelectedOrder(null)
    setDetailError('')
  }

  const updateStatus = async () => {
    if (!selectedOrder || updateLock.current) return

    const nextStatus = nextStatuses[selectedOrder.status]

    if (!nextStatus) return

    if (
      !window.confirm(
        `Mark this order as ${nextStatus}?`
      )
    ) {
      return
    }

    updateLock.current = true
    setUpdating(true)
    setDetailError('')
    setSuccess('')

    try {
      const data = await request(
        token,
        `/orders/${selectedOrder.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus
          })
        }
      )

      setSelectedOrder(previous => ({
        ...previous,
        status: data.status
      }))

      setSuccess(
        `Order marked as ${data.status} successfully.`
      )

      setRefreshKey(previous => previous + 1)

    } catch (err) {
      setDetailError(err.message)

    } finally {
      updateLock.current = false
      setUpdating(false)
    }
  }

  return (
    <section className="seller-orders-section">
      <div className="seller-products-heading">
        <div>
          <span>YOUR SALES</span>
          <h2>
            Order <em>management.</em>
          </h2>
        </div>

        <button
          className="seller-refresh"
          disabled={loading || updating}
          onClick={() =>
            setRefreshKey(previous => previous + 1)
          }
        >
          <RefreshCw
            size={16}
            className={loading ? 'spin' : ''}
          />
          Refresh
        </button>
      </div>

      {error && (
        <div className="seller-alert error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="seller-alert success" role="status">
          {success}
        </div>
      )}

      <div className="seller-orders-summary">
        <div className="seller-orders-summary-icon">
          <ShoppingBag size={24} />
        </div>

        <div>
          <span>MATCHING ORDERS</span>
          <strong>
            {loading || error
              ? '—'
              : pagination.total.toLocaleString('en-US')}
          </strong>
        </div>
      </div>

      <div className="seller-inventory-toolbar">
        <label className="seller-inventory-search">
          <Search size={18} />

          <input
            type="search"
            placeholder="Search order number, name or email..."
            value={search}
            maxLength={190}
            onChange={event =>
              setSearch(event.target.value)
            }
            aria-label="Search orders"
          />
        </label>

        <select
          className="seller-inventory-filter"
          value={status}
          aria-label="Filter order status"
          onChange={event => {
            setStatus(event.target.value)
            setPage(1)
          }}
        >
          {statuses.map(value => (
            <option key={value} value={value}>
              {value === 'all'
                ? 'All statuses'
                : formatStatus(value)}
            </option>
          ))}
        </select>

        <select
          className="seller-inventory-filter"
          value={limit}
          aria-label="Orders per page"
          onChange={event => {
            setLimit(Number(event.target.value))
            setPage(1)
          }}
        >
          <option value={10}>10 per page</option>
          <option value={20}>20 per page</option>
          <option value={50}>50 per page</option>
          <option value={100}>100 per page</option>
        </select>
      </div>

      {loading ? (
        <div className="seller-empty">
          <RefreshCw size={26} className="spin" />
          <p>Loading your orders...</p>
        </div>
      ) : error ? (
        <div className="seller-empty">
          <ShoppingBag size={32} />
          <h3>Unable to load orders.</h3>

          <button
            className="seller-add-main"
            onClick={() =>
              setRefreshKey(previous => previous + 1)
            }
          >
            Try again
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="seller-empty">
          <ShoppingBag size={34} />
          <h3>No orders found.</h3>
          <p>Try changing your search or filters.</p>

          <button
            className="seller-add-main"
            onClick={() => {
              setSearch('')
              setDebouncedSearch('')
              setStatus('all')
              setPage(1)
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className="seller-table-wrap">
            <table className="seller-table seller-orders-table">
              <thead>
                <tr>
                  <th>ORDER</th>
                  <th>CUSTOMER</th>
                  <th>DATE</th>
                  <th>ITEMS</th>
                  <th>TOTAL</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {orders.map(order => (
                  <tr key={order.id}>
                    <td>
                      <strong className="seller-order-number">
                        {order.order_number}
                      </strong>
                    </td>

                    <td>
                      <div className="seller-order-customer">
                        <strong>
                          {order.first_name} {order.last_name}
                        </strong>
                        <small>{order.email}</small>
                      </div>
                    </td>

                    <td>{formatDate(order.created_at)}</td>

                    <td>{order.item_count}</td>

                    <td className="seller-product-price">
                      {formatPrice(
                        order.total,
                        order.currency
                      )}
                    </td>

                    <td>
                      <StatusBadge status={order.status} />
                    </td>

                    <td>
                      <button
                        className="seller-order-view"
                        onClick={() => openOrder(order.id)}
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="seller-orders-pagination">
            <span>
              Showing {(page - 1) * limit + 1}–
              {Math.min(page * limit, pagination.total)}
              {' '}of {pagination.total} orders
            </span>

            <div>
              <button
                aria-label="Previous page"
                disabled={page <= 1 || loading}
                onClick={() =>
                  setPage(previous => previous - 1)
                }
              >
                <ChevronLeft size={18} />
              </button>

              <span>
                Page {page} of {pagination.total_pages}
              </span>

              <button
                aria-label="Next page"
                disabled={
                  page >= pagination.total_pages || loading
                }
                onClick={() =>
                  setPage(previous => previous + 1)
                }
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </>
      )}

      {selectedId && (
        <div className="seller-modal-backdrop">
          <div
            className="seller-modal seller-order-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="seller-order-title"
          >
            <div className="seller-modal-heading">
              <div>
                <span>ORDER DETAILS</span>

                <h2 id="seller-order-title">
                  Your sale.
                </h2>
              </div>

              <button
                onClick={closeOrder}
                disabled={updating}
                aria-label="Close order details"
              >
                <X size={22} />
              </button>
            </div>

            {detailError && (
              <div className="seller-alert error" role="alert">
                {detailError}

                <button
                  className="seller-order-view"
                  disabled={updating || detailLoading}
                  onClick={() =>
                    setRefreshKey(previous => previous + 1)
                  }
                >
                  Refresh details
                </button>
              </div>
            )}

            {detailLoading ? (
              <div className="seller-empty">
                <RefreshCw size={24} className="spin" />
                <p>Loading order details...</p>
              </div>
            ) : selectedOrder && (
              <>
                <div className="seller-order-detail-header">
                  <div>
                    <strong>
                      {selectedOrder.order_number}
                    </strong>

                    <small>
                      {formatDate(selectedOrder.created_at)}
                    </small>
                  </div>

                  <StatusBadge status={selectedOrder.status} />
                </div>

                {[
                  'paid',
                  'fulfilled',
                  'shipped',
                  'delivered'
                ].includes(selectedOrder.status) && (
                  <div className="seller-order-progress">
                    {[
                      { status: 'paid', icon: CreditCard },
                      { status: 'fulfilled', icon: Package },
                      { status: 'shipped', icon: Truck },
                      { status: 'delivered', icon: CheckCircle }
                    ].map((step, index) => {
                      const Icon = step.icon

                      const currentIndex = [
                        'paid',
                        'fulfilled',
                        'shipped',
                        'delivered'
                      ].indexOf(selectedOrder.status)

                      return (
                        <div
                          key={step.status}
                          className={
                            index <= currentIndex
                              ? 'seller-order-step completed'
                              : 'seller-order-step'
                          }
                        >
                          <span>
                            <Icon size={19} />
                          </span>

                          <small>
                            {formatStatus(step.status)}
                          </small>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="seller-order-info-grid">
                  <div>
                    <h3>
                      <User size={17} />
                      Customer
                    </h3>

                    <strong>
                      {selectedOrder.first_name}{' '}
                      {selectedOrder.last_name}
                    </strong>

                    <p>{selectedOrder.email}</p>
                  </div>

                  <div>
                    <h3>
                      <MapPin size={17} />
                      Delivery
                    </h3>

                    <strong>
                      {selectedOrder.shipping_city || '—'}
                    </strong>

                    <p>
                      {selectedOrder.shipping_country || '—'}
                    </p>
                  </div>
                </div>

                <div className="seller-order-detail-section">
                  <h3>
                    <Package size={18} />
                    Ordered products
                  </h3>

                  {(selectedOrder.items || []).map(item => (
                    <div
                      className="seller-order-item"
                      key={item.id}
                    >
                      <div className="seller-order-item-image">
                        <Package size={22} />

                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            onError={event => {
                              event.currentTarget.hidden = true
                            }}
                          />
                        )}
                      </div>

                      <div className="seller-order-item-name">
                        <strong>{item.title}</strong>

                        <small>
                          {item.sku} · Qty {item.quantity}
                        </small>

                        <small>
                          {formatPrice(
                            item.unit_price,
                            selectedOrder.currency
                          )} each
                        </small>
                      </div>

                      <strong>
                        {formatPrice(
                          item.line_total,
                          selectedOrder.currency
                        )}
                      </strong>
                    </div>
                  ))}
                </div>

                <div className="seller-order-totals">
                  {[
                    ['Subtotal', selectedOrder.subtotal],
                    ['Shipping', selectedOrder.shipping_fee],
                    ['Discount', selectedOrder.discount],
                    ['Total', selectedOrder.total]
                  ].map(([label, value]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <strong>
                        {formatPrice(
                          value,
                          selectedOrder.currency
                        )}
                      </strong>
                    </div>
                  ))}
                </div>

                <div className="seller-order-detail-section">
                  <h3>
                    <CreditCard size={18} />
                    Payment history
                  </h3>

                  {!selectedOrder.payments?.length ? (
                    <p className="seller-order-muted">
                      No payment records yet.
                    </p>
                  ) : selectedOrder.payments.map(payment => (
                    <div
                      className="seller-order-payment"
                      key={payment.id}
                    >
                      <div>
                        <strong>
                          {formatStatus(payment.provider)}
                        </strong>

                        <small>
                          {formatDate(payment.created_at)}
                        </small>
                      </div>

                      <strong>
                        {formatPrice(
                          payment.amount,
                          payment.currency
                        )}
                      </strong>

                      <StatusBadge status={payment.status} />
                    </div>
                  ))}
                </div>

                {nextStatuses[selectedOrder.status] && (
                  <button
                    className="seller-submit"
                    disabled={updating}
                    onClick={updateStatus}
                  >
                    {updating
                      ? 'UPDATING...'
                      : actionLabels[
                          selectedOrder.status
                        ].toUpperCase()}

                    {updating
                      ? <RefreshCw size={18} className="spin" />
                      : <Truck size={18} />}
                  </button>
                )}

                {selectedOrder.status === 'delivered' && (
                  <div className="seller-order-completed">
                    <CheckCircle size={20} />
                    Order delivered successfully
                  </div>
                )}

                {selectedOrder.status === 'pending' && (
                  <div className="seller-order-notice">
                    Awaiting customer payment.
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

export default SellerOrders