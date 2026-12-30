import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Package,
  ShoppingBag,
  RefreshCw,
  CalendarDays,
  Store,
  MapPin,
  CreditCard,
  Wallet,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  Truck,
  XCircle,
  Search
} from 'lucide-react'
import './App.css'
import './MyOrders.css'

function MyOrders({ token, customer, onClose }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [expandedOrder, setExpandedOrder] = useState(null)
  const [details, setDetails] = useState({})
  const [payments, setPayments] = useState({})
  const [detailsLoading, setDetailsLoading] = useState(null)
  const [detailsErrors, setDetailsErrors] = useState({})
  const [paymentProviders, setPaymentProviders] = useState({})
  const [paymentMessages, setPaymentMessages] = useState({})
  const [payingOrder, setPayingOrder] = useState(null)

  const paymentLock = useRef(false)

  const formatPrice = (price, currency) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(Number(price))
  }

  const formatDate = date => {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(date))
  }

  const formatDateTime = date => {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(date))
  }

  const request = async (url, options = {}) => {
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...options.headers
      }
    })

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(
        data.message || 'Something went wrong'
      )
    }

    return data
  }

  const loadOrders = async () => {
    setLoading(true)
    setError('')

    try {
      const data = await request('/api/orders')
      setOrders(data.orders)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    const fetchOrders = async () => {
      setLoading(true)
      setError('')

      try {
        const response = await fetch('/api/orders', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        const data = await response.json()

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || 'Failed to load your orders'
          )
        }

        if (active) {
          setOrders(data.orders)
        }
      } catch (err) {
        if (active) {
          setError(err.message)
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    fetchOrders()

    return () => {
      active = false
    }
  }, [token])

  const loadOrderDetails = async orderId => {
    setDetailsLoading(orderId)

    setDetailsErrors(previous => ({
      ...previous,
      [orderId]: ''
    }))

    try {
      const [orderData, paymentData] = await Promise.all([
        request(`/api/orders/${orderId}`),
        request(`/api/payments/${orderId}`)
      ])

      setDetails(previous => ({
        ...previous,
        [orderId]: orderData.order
      }))

      setPayments(previous => ({
        ...previous,
        [orderId]: paymentData.payments
      }))

      return true
    } catch (err) {
      setDetailsErrors(previous => ({
        ...previous,
        [orderId]: err.message
      }))

      return false
    } finally {
      setDetailsLoading(null)
    }
  }

  const toggleOrder = async orderId => {
    if (payingOrder || detailsLoading !== null) {
      return
    }

    if (expandedOrder === orderId) {
      setExpandedOrder(null)
      return
    }

    setExpandedOrder(orderId)
    await loadOrderDetails(orderId)
  }

  const retryPayment = async order => {
    if (paymentLock.current || order.status !== 'pending') {
      return
    }

    paymentLock.current = true
    setPayingOrder(order.id)

    setPaymentMessages(previous => ({
      ...previous,
      [order.id]: null
    }))

    try {
      const response = await fetch('/api/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          order_id: order.id,
          provider: paymentProviders[order.id] || 'card'
        })
      })

      const data = await response.json()

      if (
        response.ok &&
        data.success &&
        data.payment?.status === 'captured'
      ) {
        setOrders(previous =>
          previous.map(item =>
            item.id === order.id
              ? {
                  ...item,
                  status: data.order_status || 'paid'
                }
              : item
          )
        )

        setPaymentMessages(previous => ({
          ...previous,
          [order.id]: {
            type: 'success',
            text: 'Payment completed successfully.'
          }
        }))
      } else {
        setPaymentMessages(previous => ({
          ...previous,
          [order.id]: {
            type: 'error',
            text: data.payment?.status === 'failed'
              ? 'Payment failed. Please try again.'
              : data.message || 'Payment could not be completed.'
          }
        }))
      }
    } catch {
      setPaymentMessages(previous => ({
        ...previous,
        [order.id]: {
          type: 'error',
          text: 'Payment status could not be confirmed.'
        }
      }))
    } finally {
      try {
        await loadOrderDetails(order.id)

        const latestOrders = await request('/api/orders')
        setOrders(latestOrders.orders)
      } catch {
        setError('Please refresh your orders to view the latest status.')
      } finally {
        paymentLock.current = false
        setPayingOrder(null)
      }
    }
  }

  const statusConfig = {
    pending: {
      label: 'Pending payment',
      icon: Clock
    },
    paid: {
      label: 'Paid',
      icon: CheckCircle2
    },
    fulfilled: {
      label: 'Fulfilled',
      icon: Package
    },
    shipped: {
      label: 'Shipped',
      icon: Truck
    },
    delivered: {
      label: 'Delivered',
      icon: CheckCircle2
    },
    cancelled: {
      label: 'Cancelled',
      icon: XCircle
    },
    refunded: {
      label: 'Refunded',
      icon: RefreshCw
    }
  }

  const providerLabels = {
    card: 'Credit or Debit Card',
    paypal: 'PayPal',
    wallet: 'Digital Wallet',
    cod: 'Cash on Delivery',
    bank_transfer: 'Bank Transfer'
  }

  const countryLabels = {
    PS: 'Palestine',
    JO: 'Jordan',
    EG: 'Egypt',
    SA: 'Saudi Arabia',
    AE: 'United Arab Emirates',
    TR: 'Türkiye',
    US: 'United States',
    GB: 'United Kingdom',
    DE: 'Germany',
    FR: 'France'
  }

  const filters = [
    ['all', 'All orders'],
    ['pending', 'Pending'],
    ['paid', 'Paid'],
    ['fulfilled', 'Fulfilled'],
    ['shipped', 'Shipped'],
    ['delivered', 'Delivered'],
    ['cancelled', 'Cancelled'],
    ['refunded', 'Refunded']
  ]

  const paidCount = orders.filter(order =>
    ['paid', 'fulfilled', 'shipped', 'delivered']
      .includes(order.status)
  ).length

  const pendingCount = orders.filter(
    order => order.status === 'pending'
  ).length

  const filteredOrders = orders.filter(order => {
    const matchesFilter =
      filter === 'all' || order.status === filter

    const query = search.trim().toLowerCase()

    const matchesSearch =
      !query ||
      order.order_number.toLowerCase().includes(query) ||
      order.store_name?.toLowerCase().includes(query)

    return matchesFilter && matchesSearch
  })

  return (
    <main className="myorders-page">
      <header className="seller-access-header">
        <button
          className="seller-access-back"
          onClick={onClose}
          disabled={payingOrder !== null}
        >
          <ArrowLeft size={16} />
          Back to shopping
        </button>

        <button
          className="seller-access-brand"
          onClick={onClose}
          disabled={payingOrder !== null}
        >
          vendora<span>.</span>
        </button>

        <span className="seller-access-label">
          MY ACCOUNT
        </span>
      </header>

      <section className="myorders-content">
        <div className="myorders-heading">
          <div>
            <span className="seller-access-kicker">
              YOUR ORDER JOURNEY
            </span>

            <h1>
              My <em>orders.</em>
            </h1>

            <p>
              Every little discovery, all in one place.
              Track your purchases and revisit your favourites.
            </p>
          </div>

          <div className="myorders-customer">
            <div className="myorders-avatar">
              {customer?.first_name?.charAt(0)?.toUpperCase() || 'V'}
            </div>

            <div>
              <span>YOUR ACCOUNT</span>

              <strong>
                {customer?.first_name} {customer?.last_name}
              </strong>

              <p>{customer?.email}</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="seller-alert error" role="alert">
            {error}
          </div>
        )}

        <div className="myorders-stats">
          <article className="myorders-stat">
            <div className="myorders-stat-icon">
              <ShoppingBag size={23} />
            </div>

            <div>
              <span>Total orders</span>
              <strong>{orders.length}</strong>
            </div>
          </article>

          <article className="myorders-stat">
            <div className="myorders-stat-icon">
              <CheckCircle2 size={23} />
            </div>

            <div>
              <span>Paid orders</span>
              <strong>{paidCount}</strong>
            </div>
          </article>

          <article className="myorders-stat">
            <div className="myorders-stat-icon">
              <Clock size={23} />
            </div>

            <div>
              <span>Pending payment</span>
              <strong>{pendingCount}</strong>
            </div>
          </article>
        </div>

        <section className="myorders-history">
          <div className="myorders-section-heading">
            <div>
              <span className="seller-access-card-label">
                YOUR PURCHASE HISTORY
              </span>

              <h2>
                Order <em>history.</em>
              </h2>
            </div>

            <button
              className="myorders-refresh"
              onClick={loadOrders}
              disabled={
                loading ||
                payingOrder !== null ||
                detailsLoading !== null
              }
            >
              <RefreshCw
                size={17}
                className={loading ? 'spin' : ''}
              />
              Refresh
            </button>
          </div>

          <div className="myorders-toolbar">
            <div className="myorders-filters">
              {filters.map(([value, label]) => (
                <button
                  key={value}
                  className={
                    filter === value
                      ? 'myorders-filter active'
                      : 'myorders-filter'
                  }
                  onClick={() => setFilter(value)}
                  disabled={payingOrder !== null}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="myorders-search">
              <Search size={18} />

              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search orders..."
                disabled={payingOrder !== null}
              />
            </label>
          </div>

          {loading ? (
            <div className="myorders-empty">
              <RefreshCw size={32} className="spin" />
              <p>Loading your orders...</p>
            </div>
          ) : error && orders.length === 0 ? (
            <div className="myorders-empty">
              <Package size={44} />

              <h3>Unable to load your orders.</h3>

              <button
                className="myorders-primary"
                onClick={loadOrders}
              >
                TRY AGAIN
                <RefreshCw size={17} />
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="myorders-empty">
              <ShoppingBag size={48} />

              <h3>No orders yet.</h3>

              <p>
                Your next favourite discovery is waiting.
              </p>

              <button
                className="myorders-primary"
                onClick={onClose}
              >
                EXPLORE VENDORA
                <ArrowUpRight size={18} />
              </button>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="myorders-empty">
              <Search size={38} />

              <h3>No matching orders.</h3>

              <p>Try a different search or filter.</p>

              <button
                className="myorders-primary"
                onClick={() => {
                  setSearch('')
                  setFilter('all')
                }}
              >
                CLEAR FILTERS
              </button>
            </div>
          ) : (
            <div className="myorders-list">
              {filteredOrders.map(order => {
                const config =
                  statusConfig[order.status] || {
                    label: order.status,
                    icon: Package
                  }

                const StatusIcon = config.icon

                const isExpanded =
                  expandedOrder === order.id

                const orderDetails = details[order.id]

                const orderPayments =
                  payments[order.id] || []

                const paymentMessage =
                  paymentMessages[order.id]

                return (
                  <article
                    className="myorders-card"
                    key={order.id}
                  >
                    <div className="myorders-card-header">
                      <div className="myorders-order-icon">
                        <Package size={25} />
                      </div>

                      <div className="myorders-order-identity">
                        <span>ORDER NUMBER</span>
                        <h3>{order.order_number}</h3>
                      </div>

                      <span
                        className={`myorders-status ${order.status}`}
                      >
                        <StatusIcon size={15} />
                        {config.label}
                      </span>
                    </div>

                    <div className="myorders-card-info">
                      <div className="myorders-info-item">
                        <CalendarDays size={18} />

                        <div>
                          <span>Order date</span>

                          <strong>
                            {formatDate(order.created_at)}
                          </strong>
                        </div>
                      </div>

                      <div className="myorders-info-item">
                        <Store size={18} />

                        <div>
                          <span>Store</span>
                          <strong>{order.store_name}</strong>
                        </div>
                      </div>

                      <div className="myorders-info-item">
                        <ShoppingBag size={18} />

                        <div>
                          <span>Items</span>
                          <strong>{order.item_count}</strong>
                        </div>
                      </div>

                      <div className="myorders-info-item">
                        <CreditCard size={18} />

                        <div>
                          <span>Order total</span>

                          <strong className="myorders-price">
                            {formatPrice(
                              order.total,
                              order.currency
                            )}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="myorders-card-actions">
                      <button
                        className="myorders-details-button"
                        onClick={() => toggleOrder(order.id)}
                        aria-expanded={isExpanded}
                        disabled={
                          payingOrder !== null ||
                          detailsLoading !== null
                        }
                      >
                        {isExpanded
                          ? 'HIDE ORDER DETAILS'
                          : 'VIEW ORDER DETAILS'}

                        {isExpanded
                          ? <ChevronUp size={17} />
                          : <ChevronDown size={17} />}
                      </button>

                      {order.status === 'pending' && (
                        <span className="myorders-pending-note">
                          <Clock size={15} />
                          Payment required
                        </span>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="myorders-expanded">
                        {detailsLoading === order.id ? (
                          <div className="myorders-detail-loading">
                            <RefreshCw
                              size={25}
                              className="spin"
                            />

                            <p>Loading order details...</p>
                          </div>
                        ) : detailsErrors[order.id] ? (
                          <div>
                            <div className="seller-alert error">
                              {detailsErrors[order.id]}
                            </div>

                            <button
                              className="myorders-primary"
                              onClick={() =>
                                loadOrderDetails(order.id)
                              }
                              disabled={payingOrder !== null}
                            >
                              TRY AGAIN
                              <RefreshCw size={16} />
                            </button>
                          </div>
                        ) : orderDetails && (
                          <>
                            <section className="myorders-detail-section">
                              <h4>
                                <ShoppingBag size={19} />
                                Order items
                              </h4>

                              <div className="myorders-products">
                                {orderDetails.items.map(item => (
                                  <article
                                    className="myorders-product"
                                    key={item.id}
                                  >
                                    <div className="myorders-product-image">
                                      {item.image_url ? (
                                        <img
                                          src={item.image_url}
                                          alt={item.title}
                                        />
                                      ) : (
                                        <span>
                                          {item.title
                                            ?.charAt(0)
                                            ?.toUpperCase() || 'V'}
                                        </span>
                                      )}
                                    </div>

                                    <div className="myorders-product-info">
                                      <h5>{item.title}</h5>
                                      <p>{item.category}</p>

                                      <span>
                                        Quantity: {item.quantity}
                                      </span>

                                      <span>
                                        Unit price: {' '}
                                        {formatPrice(
                                          item.unit_price,
                                          orderDetails.currency
                                        )}
                                      </span>
                                    </div>

                                    <strong>
                                      {formatPrice(
                                        item.line_total,
                                        orderDetails.currency
                                      )}
                                    </strong>
                                  </article>
                                ))}
                              </div>
                            </section>

                            <div className="myorders-detail-grid">
                              <section className="myorders-detail-section">
                                <h4>
                                  <MapPin size={19} />
                                  Shipping details
                                </h4>

                                <div className="myorders-shipping">
                                  <span>City</span>

                                  <strong>
                                    {orderDetails.shipping_city}
                                  </strong>

                                  <span>Country</span>

                                  <strong>
                                    {countryLabels[
                                      orderDetails.shipping_country
                                    ] ||
                                      orderDetails.shipping_country}
                                  </strong>
                                </div>
                              </section>

                              <section className="myorders-detail-section">
                                <h4>
                                  <CreditCard size={19} />
                                  Order summary
                                </h4>

                                <div className="myorders-summary">
                                  <div>
                                    <span>Subtotal</span>

                                    <strong>
                                      {formatPrice(
                                        orderDetails.subtotal,
                                        orderDetails.currency
                                      )}
                                    </strong>
                                  </div>

                                  <div>
                                    <span>Shipping</span>

                                    <strong>
                                      {Number(orderDetails.shipping_fee) === 0
                                        ? 'Free'
                                        : formatPrice(
                                            orderDetails.shipping_fee,
                                            orderDetails.currency
                                          )}
                                    </strong>
                                  </div>

                                  <div>
                                    <span>Discount</span>

                                    <strong>
                                      {formatPrice(
                                        orderDetails.discount,
                                        orderDetails.currency
                                      )}
                                    </strong>
                                  </div>

                                  <div className="myorders-summary-total">
                                    <span>Total</span>

                                    <strong>
                                      {formatPrice(
                                        orderDetails.total,
                                        orderDetails.currency
                                      )}
                                    </strong>
                                  </div>
                                </div>
                              </section>
                            </div>

                            <section className="myorders-detail-section">
                              <h4>
                                <Wallet size={19} />
                                Payment history
                              </h4>

                              {orderPayments.length === 0 ? (
                                <p className="myorders-no-payments">
                                  No payments have been recorded.
                                </p>
                              ) : (
                                <div className="myorders-payments">
                                  {orderPayments.map(payment => (
                                    <article
                                      className="myorders-payment"
                                      key={payment.id}
                                    >
                                      <div className="myorders-payment-icon">
                                        {payment.provider === 'card'
                                          ? <CreditCard size={22} />
                                          : <Wallet size={22} />}
                                      </div>

                                      <div className="myorders-payment-info">
                                        <strong>
                                          {providerLabels[payment.provider] ||
                                            payment.provider}
                                        </strong>

                                        <span>
                                          {formatDateTime(
                                            payment.created_at
                                          )}
                                        </span>

                                        <span>
                                          Reference: {payment.provider_ref || '—'}
                                        </span>
                                      </div>

                                      <div className="myorders-payment-result">
                                        <strong>
                                          {formatPrice(
                                            payment.amount,
                                            payment.currency
                                          )}
                                        </strong>

                                        <span
                                          className={`myorders-payment-status ${payment.status}`}
                                        >
                                          {payment.status === 'captured'
                                            ? 'Paid'
                                            : payment.status === 'failed'
                                              ? 'Failed'
                                              : payment.status === 'refunded'
                                                ? 'Refunded'
                                                : payment.status}
                                        </span>
                                      </div>
                                    </article>
                                  ))}
                                </div>
                              )}
                            </section>

                            {paymentMessage && (
                              <div
                                className={`myorders-message ${paymentMessage.type}`}
                                role="status"
                              >
                                {paymentMessage.text}
                              </div>
                            )}

                            {order.status === 'pending' && (
                              <section className="myorders-retry">
                                <div>
                                  <h4>Complete your payment.</h4>

                                  <p>
                                    Your order is waiting for payment.
                                  </p>
                                </div>

                                <label className="myorders-payment-select">
                                  Payment method

                                  <select
                                    value={
                                      paymentProviders[order.id] || 'card'
                                    }
                                    onChange={event =>
                                      setPaymentProviders(previous => ({
                                        ...previous,
                                        [order.id]: event.target.value
                                      }))
                                    }
                                    disabled={payingOrder !== null}
                                  >
                                    <option value="card">
                                      Credit or Debit Card
                                    </option>

                                    <option value="paypal">
                                      PayPal
                                    </option>

                                    <option value="wallet">
                                      Digital Wallet
                                    </option>
                                  </select>
                                </label>

                                <button
                                  className="myorders-primary"
                                  onClick={() => retryPayment(order)}
                                  disabled={payingOrder !== null}
                                >
                                  {payingOrder === order.id
                                    ? 'PROCESSING...'
                                    : 'COMPLETE PAYMENT'}

                                  {payingOrder === order.id ? (
                                    <RefreshCw
                                      size={17}
                                      className="spin"
                                    />
                                  ) : (
                                    <ArrowUpRight size={18} />
                                  )}
                                </button>
                              </section>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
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

export default MyOrders