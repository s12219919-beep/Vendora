
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ShoppingBag,
  Minus,
  Plus,
  Trash2,
  LockKeyhole,
  RefreshCw
} from 'lucide-react'
import './App.css'
import './Cart.css'

const EMPTY_CART = {
  items: [],
  count: 0,
  totals: []
}

function Cart({ token, onClose, onCartChange, onCheckout }) {
  const [cart, setCart] = useState(EMPTY_CART)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const formatPrice = (price, currency) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(Number(price))
  }

  const request = useCallback(async (path = '', options = {}) => {
    const response = await fetch(`/api/cart${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      }
    })

    const data = await response.json()

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Something went wrong')
    }

    return data.cart
  }, [token])

  const loadCart = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const data = await request()

      setCart(data)
      onCartChange(data.count)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [request, onCartChange])

  useEffect(() => {
    loadCart()
  }, [loadCart])

  const updateQuantity = async (productId, quantity) => {
    if (quantity < 1 || busy) return

    try {
      setBusy(true)
      setError('')

      const data = await request(`/items/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity })
      })

      setCart(data)
      onCartChange(data.count)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const removeItem = async productId => {
    if (busy) return

    try {
      setBusy(true)
      setError('')

      const data = await request(`/items/${productId}`, {
        method: 'DELETE'
      })

      setCart(data)
      onCartChange(data.count)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const clearCart = async () => {
    if (busy) return

    if (!window.confirm('Remove all items from your bag?')) {
      return
    }

    try {
      setBusy(true)
      setError('')

      const data = await request('', {
        method: 'DELETE'
      })

      setCart(data)
      onCartChange(data.count)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const unavailable = cart.items.some(item => !item.available)

  return (
    <main className="customer-cart-page">
      <header className="seller-access-header">
        <button className="seller-access-back" onClick={onClose}>
          <ArrowLeft size={16} />
          Back to storefront
        </button>

        <button className="seller-access-brand" onClick={onClose}>
          vendora<span>.</span>
        </button>

        <span className="seller-access-label">
          YOUR SHOPPING BAG
        </span>
      </header>

      <section className="customer-cart-content">
        <div className="customer-cart-heading">
          <div>
            <span className="seller-access-kicker">
              YOUR CURATED FINDS
            </span>

            <h1>
              Your shopping <em>bag.</em>
            </h1>

            <p>
              A little closer to your next favorite thing.
            </p>
          </div>

          <div className="customer-cart-count">
            <ShoppingBag size={22} />

            <span>
              {cart.count} {cart.count === 1 ? 'ITEM' : 'ITEMS'} IN YOUR BAG
            </span>
          </div>
        </div>

        {error && (
          <div className="seller-alert error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="customer-cart-empty">
            <RefreshCw className="spin" size={30} />

            <p>Loading your shopping bag...</p>
          </div>
        ) : error && cart.items.length === 0 ? (
          <div className="customer-cart-empty">
            <ShoppingBag size={42} />

            <h2>We couldn't load your bag.</h2>

            <button
              className="customer-cart-primary"
              onClick={loadCart}
            >
              TRY AGAIN
              <RefreshCw size={17} />
            </button>
          </div>
        ) : cart.items.length === 0 ? (
          <div className="customer-cart-empty">
            <ShoppingBag size={48} />

            <h2>
              Your bag is <em>waiting.</em>
            </h2>

            <p>
              Discover something wonderful and make it yours.
            </p>

            <button
              className="customer-cart-primary"
              onClick={onClose}
            >
              EXPLORE THE COLLECTION
              <ArrowUpRight size={18} />
            </button>
          </div>
        ) : (
          <div className="customer-cart-layout">
            <div className="customer-cart-products">
              <div className="customer-cart-table-heading">
                <span>PRODUCT</span>
                <span>QUANTITY</span>
                <span>TOTAL</span>
              </div>

              {cart.items.map(item => (
                <article
                  className="customer-cart-item"
                  key={item.id}
                >
                  <div className="customer-cart-product">
                    <div className="customer-cart-image">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.title}
                        />
                      ) : (
                        <span>
                          {item.title?.charAt(0)?.toUpperCase() || 'V'}
                        </span>
                      )}
                    </div>

                    <div className="customer-cart-product-info">
                      <span className="customer-cart-category">
                        {item.category || 'CURATED COLLECTION'}
                      </span>

                      <h3>{item.title}</h3>

                      <p>{item.store_name}</p>

                      <strong>
                        {formatPrice(item.price, item.currency)}
                      </strong>

                      <span
                        className={
                          item.available
                            ? 'customer-cart-stock'
                            : 'customer-cart-stock unavailable'
                        }
                      >
                        {item.available
                          ? '● In stock'
                          : '● Not enough stock'}
                      </span>
                    </div>
                  </div>

                  <div className="customer-cart-quantity">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${item.title}`}
                      disabled={busy || item.quantity <= 1}
                      onClick={() =>
                        updateQuantity(item.id, item.quantity - 1)
                      }
                    >
                      <Minus size={15} />
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      type="button"
                      aria-label={`Increase quantity of ${item.title}`}
                      disabled={
                        busy ||
                        item.quantity >= Number(item.stock_qty) ||
                        item.quantity >= 999
                      }
                      onClick={() =>
                        updateQuantity(item.id, item.quantity + 1)
                      }
                    >
                      <Plus size={15} />
                    </button>
                  </div>

                  <div className="customer-cart-item-total">
                    <strong>
                      {formatPrice(item.line_total, item.currency)}
                    </strong>

                    <button
                      disabled={busy}
                      onClick={() => removeItem(item.id)}
                    >
                      <Trash2 size={14} />
                      Remove
                    </button>
                  </div>
                </article>
              ))}

              <div className="customer-cart-actions">
                <button onClick={onClose}>
                  <ArrowLeft size={16} />
                  Continue shopping
                </button>

                <button
                  onClick={clearCart}
                  disabled={busy}
                >
                  <Trash2 size={15} />
                  Clear bag
                </button>
              </div>
            </div>

            <aside className="customer-cart-summary">
              <span className="seller-access-card-label">
                THE DETAILS
              </span>

              <h2>
                Order <em>summary.</em>
              </h2>

              {cart.totals.map(total => (
                <div
                  className="customer-cart-subtotal"
                  key={total.currency}
                >
                  <span>Subtotal ({total.currency})</span>

                  <strong>
                    {formatPrice(total.subtotal, total.currency)}
                  </strong>
                </div>
              ))}

              <div className="customer-cart-divider" />

              {cart.totals.map(total => (
                <div
                  className="customer-cart-grand-total"
                  key={total.currency}
                >
                  <span>Total ({total.currency})</span>

                  <strong>
                    {formatPrice(total.subtotal, total.currency)}
                  </strong>
                </div>
              ))}

              <p className="customer-cart-summary-note">
                Shipping and applicable charges will be calculated
                at checkout.
              </p>

              {unavailable && (
                <p className="seller-alert error">
                  Please update unavailable items before checkout.
                </p>
              )}

              <button
                className="customer-cart-primary"
                onClick={() => onCheckout?.()}
                disabled={busy || unavailable || !onCheckout}
              >
                PROCEED TO CHECKOUT
                <ArrowUpRight size={18} />
              </button>

              <div className="customer-cart-secure">
                <LockKeyhole size={14} />
                SECURE CHECKOUT
              </div>
            </aside>
          </div>
        )}
      </section>

      <footer className="seller-access-bottom">
        <span>VENDORA — THE ART OF DISCOVERING</span>
        <span>A curated world of shopping, made for you.</span>
      </footer>
    </main>
  )
}

export default Cart
