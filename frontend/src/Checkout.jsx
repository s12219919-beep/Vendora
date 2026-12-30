import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ShoppingBag,
  CreditCard,
  Wallet,
  CheckCircle2,
  RefreshCw,
  MapPin,
  Package
} from 'lucide-react'
import './App.css'
import './Checkout.css'

function Checkout({ token, customer, onClose, onCartChange, onOrders }) {
  const [cart, setCart] = useState({
    items: [],
    count: 0,
    totals: []
  })

  const [city, setCity] = useState('')
  const [country, setCountry] = useState('PS')
  const [provider, setProvider] = useState('card')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [orders, setOrders] = useState([])
  const [paymentResults, setPaymentResults] = useState({})
  const [attemptStarted, setAttemptStarted] = useState(false)
  const [cartWarning, setCartWarning] = useState('')

  const checkoutRequest = useRef(null)
  const submitLock = useRef(false)

  const formatPrice = (price, currency) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(Number(price))
  }

  useEffect(() => {
    let active = true

    const loadCart = async () => {
      try {
        const response = await fetch('/api/cart', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        })

        const data = await response.json()

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || 'Failed to load shopping bag'
          )
        }

        if (active) {
          setCart(data.cart)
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

    loadCart()

    return () => {
      active = false
    }
  }, [token])

  const refreshCartCount = async () => {
    try {
      const response = await fetch('/api/cart', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error('Failed to refresh shopping bag')
      }

      onCartChange?.(data.cart.count)
    } catch {
      setCartWarning(
        'Please reopen your bag to refresh its contents.'
      )
    }
  }

  const processPayments = async (
    createdOrders,
    paymentProvider
  ) => {
    const results = { ...paymentResults }

    for (const order of createdOrders) {
      if (results[order.id]?.status === 'captured') {
        continue
      }

      try {
        const response = await fetch('/api/payments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            order_id: order.id,
            provider: paymentProvider
          })
        })

        const data = await response.json()

        if (
          response.ok &&
          data.success &&
          data.payment?.status === 'captured'
        ) {
          results[order.id] = {
            status: 'captured',
            message: 'Payment completed successfully.',
            payment: data.payment
          }
        } else {
          results[order.id] = {
            status: data.payment?.status === 'failed'
              ? 'failed'
              : 'unknown',
            message: data.payment?.status === 'failed'
              ? 'Payment could not be completed. Please try again.'
              : data.message || 'Payment was not completed'
          }
        }
      } catch {
        results[order.id] = {
          status: 'unknown',
          message: 'Payment status could not be confirmed'
        }
      }

      setPaymentResults({ ...results })
    }
  }

  const handleCheckout = async event => {
    event.preventDefault()

    if (
      submitLock.current ||
      loading ||
      orders.length > 0 ||
      cart.items.length === 0
    ) {
      return
    }

    if (!city.trim() || city.trim().length > 80) {
      setError('Please enter a valid shipping city')
      return
    }

    if (!/^[A-Z]{2}$/.test(country)) {
      setError('Please select a valid country')
      return
    }

    if (cart.items.some(item => !item.available)) {
      setError('Please update unavailable items in your bag')
      return
    }

    submitLock.current = true
    setBusy(true)
    setError('')
    setAttemptStarted(true)

    try {
      if (!checkoutRequest.current) {
        checkoutRequest.current = {
          shipping_city: city.trim(),
          shipping_country: country,
          request_key: crypto.randomUUID(),
          items: cart.items.map(item => ({
            product_id: item.id,
            quantity: item.quantity
          }))
        }
      }

      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(checkoutRequest.current)
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Failed to create orders'
        )
      }

      const createdOrders = data.orders

      setOrders(createdOrders)

      if (data.cart_cleared === false) {
        setCartWarning(
          'Orders were created. Please review your shopping bag.'
        )
      }

      if (data.cart_cleared === true) {
        onCartChange?.(0)
      } else {
        await refreshCartCount()
      }

      await processPayments(
        createdOrders,
        provider
      )
    } catch (err) {
      setError(err.message)
    } finally {
      submitLock.current = false
      setBusy(false)
    }
  }

  const retryPayments = async () => {
    if (submitLock.current || orders.length === 0) {
      return
    }

    submitLock.current = true
    setBusy(true)
    setError('')

    try {
      await processPayments(
        orders,
        provider
      )
    } finally {
      submitLock.current = false
      setBusy(false)
    }
  }

  const paymentMethods = [
    {
      id: 'card',
      label: 'Credit or Debit Card',
      icon: CreditCard
    },
    {
      id: 'paypal',
      label: 'PayPal',
      icon: Wallet
    },
    {
      id: 'wallet',
      label: 'Digital Wallet',
      icon: Wallet
    }
  ]

  const countries = [
    ['PS', 'Palestine'],
    ['JO', 'Jordan'],
    ['EG', 'Egypt'],
    ['SA', 'Saudi Arabia'],
    ['AE', 'United Arab Emirates'],
    ['TR', 'Türkiye'],
    ['US', 'United States'],
    ['GB', 'United Kingdom'],
    ['DE', 'Germany'],
    ['FR', 'France']
  ]

  const allPaid =
    orders.length > 0 &&
    orders.every(
      order =>
        paymentResults[order.id]?.status === 'captured'
    )

  const unavailable = cart.items.some(
    item => !item.available
  )

  return (
    <main className="checkout-page">
      <header className="seller-access-header">
        <button
          className="seller-access-back"
          onClick={onClose}
          disabled={busy}
        >
          <ArrowLeft size={16} />
          Back to shopping bag
        </button>

        <button
          className="seller-access-brand"
          onClick={onClose}
          disabled={busy}
        >
          vendora<span>.</span>
        </button>

        <span className="seller-access-label">
          CHECKOUT
        </span>
      </header>

      <section className="checkout-content">
        <div className="checkout-heading">
          <div>
            <span className="seller-access-kicker">
              THE FINAL TOUCH
            </span>

            <h1>
              Your <em>checkout.</em>
            </h1>

            <p>
              A few little details before your discoveries
              become yours.
            </p>
          </div>
        </div>

        {error && (
          <div className="seller-alert error" role="alert">
            {error}
          </div>
        )}

        {cartWarning && (
          <div className="checkout-notice">
            {cartWarning}
          </div>
        )}

        {loading ? (
          <div className="checkout-empty">
            <RefreshCw className="spin" size={30} />
            <p>Preparing your checkout...</p>
          </div>
        ) : orders.length > 0 ? (
          <section className="checkout-confirmation">
            {busy ? (
              <RefreshCw className="spin" size={48} />
            ) : allPaid ? (
              <CheckCircle2 size={54} />
            ) : (
              <Package size={48} />
            )}

            <span className="seller-access-kicker">
              YOUR ORDER JOURNEY
            </span>

            <h2>
              {busy
                ? 'Processing your payments.'
                : allPaid
                  ? 'Thank you for shopping.'
                  : 'Your orders have been created.'}
            </h2>

            <p>
              {busy
                ? 'Please keep this page open.'
                : allPaid
                  ? 'Your orders have been confirmed.'
                  : 'Some payments still require your attention.'}
            </p>

            <div className="checkout-confirmation-orders">
              {orders.map(order => {
                const payment = paymentResults[order.id]

                return (
                  <article
                    className="checkout-confirmation-order"
                    key={order.id}
                  >
                    <div>
                      <span>ORDER NUMBER</span>
                      <h3>{order.order_number}</h3>
                      <p>{order.store_name}</p>
                    </div>

                    <div>
                      <strong>
                        {formatPrice(
                          order.total,
                          order.currency
                        )}
                      </strong>

                      <span
                        className={
                          payment?.status === 'captured'
                            ? 'checkout-payment-paid'
                            : 'checkout-payment-pending'
                        }
                      >
                        {payment?.status === 'captured'
                          ? 'Paid'
                          : payment?.status === 'failed'
                            ? 'Payment failed'
                            : 'Awaiting confirmation'}
                      </span>

                      {payment?.message && (
                        <p>{payment.message}</p>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>

            {!allPaid && !busy && (
              <button
                className="checkout-primary"
                onClick={retryPayments}
              >
                RETRY REMAINING PAYMENTS
                <RefreshCw size={17} />
              </button>
            )}

            <button
              className="checkout-primary"
              onClick={onOrders}
              disabled={busy || !onOrders}
            >
              VIEW MY ORDERS
              <ArrowUpRight size={18} />
            </button>

            <button
              className="checkout-text-button"
              onClick={onClose}
              disabled={busy}
            >
              <ArrowLeft size={16} />
              Back to shopping bag
            </button>
          </section>
        ) : cart.items.length === 0 ? (
          <div className="checkout-empty">
            <ShoppingBag size={46} />

            <h2>Your bag is empty.</h2>

            <button
              className="checkout-primary"
              onClick={onClose}
            >
              BACK TO SHOPPING BAG
              <ArrowLeft size={17} />
            </button>
          </div>
        ) : (
          <form
            className="checkout-layout"
            onSubmit={handleCheckout}
          >
            <div className="checkout-main">
              <section className="checkout-card">
                <div className="checkout-card-heading">
                  <span className="checkout-step">01</span>

                  <div>
                    <span className="seller-access-card-label">
                      YOUR INFORMATION
                    </span>

                    <h2>Customer details.</h2>
                  </div>
                </div>

                <div className="checkout-fields">
                  <label className="checkout-field">
                    First name

                    <input
                      value={customer?.first_name || ''}
                      readOnly
                    />
                  </label>

                  <label className="checkout-field">
                    Last name

                    <input
                      value={customer?.last_name || ''}
                      readOnly
                    />
                  </label>

                  <label className="checkout-field full">
                    Email address

                    <input
                      type="email"
                      value={customer?.email || ''}
                      readOnly
                    />
                  </label>
                </div>
              </section>

              <section className="checkout-card">
                <div className="checkout-card-heading">
                  <span className="checkout-step">02</span>

                  <div>
                    <span className="seller-access-card-label">
                      WHERE TO DELIVER
                    </span>

                    <h2>Shipping details.</h2>
                  </div>

                  <MapPin size={22} />
                </div>

                <div className="checkout-fields">
                  <label className="checkout-field">
                    City

                    <input
                      value={city}
                      onChange={event =>
                        setCity(event.target.value)
                      }
                      placeholder="Enter your city"
                      maxLength={80}
                      required
                      disabled={busy || attemptStarted}
                    />
                  </label>

                  <label className="checkout-field">
                    Country

                    <select
                      value={country}
                      onChange={event =>
                        setCountry(event.target.value)
                      }
                      disabled={busy || attemptStarted}
                      required
                    >
                      {countries.map(([code, name]) => (
                        <option
                          key={code}
                          value={code}
                        >
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>

              <section className="checkout-card">
                <div className="checkout-card-heading">
                  <span className="checkout-step">03</span>

                  <div>
                    <span className="seller-access-card-label">
                      THE PAYMENT
                    </span>

                    <h2>Payment method.</h2>
                  </div>
                </div>

                <div className="checkout-payment-methods">
                  {paymentMethods.map(method => {
                    const Icon = method.icon

                    return (
                      <label
                        key={method.id}
                        className={
                          provider === method.id
                            ? 'checkout-payment-method selected'
                            : 'checkout-payment-method'
                        }
                      >
                        <input
                          type="radio"
                          name="payment"
                          value={method.id}
                          checked={provider === method.id}
                          onChange={() =>
                            setProvider(method.id)
                          }
                          disabled={busy || attemptStarted}
                        />

                        <Icon size={24} />

                        <div>
                          <strong>{method.label}</strong>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </section>
            </div>

            <aside className="checkout-summary">
              <span className="seller-access-card-label">
                YOUR CURATED FINDS
              </span>

              <h2>
                Order <em>summary.</em>
              </h2>

              <div className="checkout-summary-products">
                {cart.items.map(item => (
                  <article
                    className="checkout-summary-product"
                    key={item.id}
                  >
                    <div className="checkout-product-image">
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

                    <div className="checkout-product-info">
                      <h3>{item.title}</h3>
                      <p>{item.store_name}</p>
                      <span>
                        Quantity: {item.quantity}
                      </span>
                    </div>

                    <strong>
                      {formatPrice(
                        item.line_total,
                        item.currency
                      )}
                    </strong>
                  </article>
                ))}
              </div>

              <div className="checkout-summary-count">
                <span>Items in your bag</span>
                <strong>{cart.count}</strong>
              </div>

              {cart.totals.map(total => (
                <div
                  className="checkout-summary-row"
                  key={total.currency}
                >
                  <span>
                    Subtotal ({total.currency})
                  </span>

                  <strong>
                    {formatPrice(
                      total.subtotal,
                      total.currency
                    )}
                  </strong>
                </div>
              ))}

              <div className="checkout-summary-row">
                <span>Shipping</span>
                <strong>Free</strong>
              </div>

              <div className="checkout-summary-divider" />

              {cart.totals.map(total => (
                <div
                  className="checkout-summary-total"
                  key={total.currency}
                >
                  <span>Total ({total.currency})</span>

                  <strong>
                    {formatPrice(
                      total.subtotal,
                      total.currency
                    )}
                  </strong>
                </div>
              ))}

              <p className="checkout-summary-note">
                Products from different stores will be
                processed as separate orders.
              </p>

              {unavailable && (
                <div className="seller-alert error">
                  Please update unavailable products
                  before checkout.
                </div>
              )}

              {attemptStarted && error && (
                <div className="checkout-notice">
                  Please retry your checkout.
                </div>
              )}

              <button
                type="submit"
                className="checkout-primary"
                disabled={busy || unavailable}
              >
                {busy
                  ? 'PROCESSING...'
                  : attemptStarted
                    ? 'RETRY CHECKOUT'
                    : 'PLACE ORDER'}

                {busy ? (
                  <RefreshCw
                    size={17}
                    className="spin"
                  />
                ) : (
                  <ArrowUpRight size={18} />
                )}
              </button>
            </aside>
          </form>
        )}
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

export default Checkout