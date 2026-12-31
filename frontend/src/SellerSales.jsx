import { useEffect, useState } from 'react'
import {
  ShoppingBag, TrendingUp, Wallet,
  BarChart3, RefreshCw, CheckCircle2
} from 'lucide-react'
import './SellerSales.css'

const number = value =>
  Number(value || 0).toLocaleString('en-US')

const money = (value, currency) => {
  if (!currency) return '—'
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency
    }).format(Number(value || 0))
  } catch {
    return `${Number(value || 0).toFixed(2)} ${currency}`
  }
}

export default function SellerSales({ token }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [currency, setCurrency] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function loadSales() {
      setLoading(true)
      setError('')

      try {
        const response = await fetch('/api/seller/sales', {
          headers: {
            Authorization: `Bearer ${token}`
          },
          signal: controller.signal
        })

        const result = await response.json()

        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Unable to load sales')
        }

        if (!controller.signal.aborted) setData(result)
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    loadSales()
    return () => controller.abort()
  }, [token, refreshKey])

  const currencies = [...new Set([
    ...(data?.summary || []).map(row => row.currency),
    ...(data?.revenue || []).map(row => row.currency)
  ])].sort()

  const selectedCurrency = currencies.includes(currency)
    ? currency
    : currencies[0]

  const summary = data?.summary?.find(
    row => row.currency === selectedCurrency
  ) || {}

  const revenue = data?.revenue?.find(
    row => row.currency === selectedCurrency
  ) || {}

  const months = (data?.monthly_sales || []).filter(
    row => row.currency === selectedCurrency
  )

  const maxSales = Math.max(1, ...months.map(row => Number(row.sales)))
  const statuses = data?.order_statuses || []
  const totalOrders = statuses.reduce(
    (sum, row) => sum + Number(row.total), 0
  )

  const cards = [
    [ShoppingBag, 'TOTAL ORDERS', number(summary.total_orders)],
    [CheckCircle2, 'CONFIRMED SALES', number(summary.completed_sales)],
    [TrendingUp, 'TOTAL SALES', money(summary.total_sales, selectedCurrency)],
    [Wallet, 'CAPTURED REVENUE', money(revenue.captured_revenue, selectedCurrency)],
    [BarChart3, 'AVERAGE ORDER VALUE', money(summary.average_order_value, selectedCurrency)]
  ]

  return (
    <section className="seller-sales">
      <div className="sales-heading">
        <div>
          <h2>Sales <em>analytics.</em></h2>
          <p>All-time performance for your store.</p>
        </div>

        <div className="sales-actions">
          {currencies.length > 0 && (
            <select
              aria-label="Sales currency"
              value={selectedCurrency || ''}
              onChange={event => setCurrency(event.target.value)}
            >
              {currencies.map(code => (
                <option key={code}>{code}</option>
              ))}
            </select>
          )}

          <button
            onClick={() => setRefreshKey(value => value + 1)}
            disabled={loading}
          >
            <RefreshCw size={17} /> Refresh data
          </button>
        </div>
      </div>

      {loading ? (
        <div className="sales-panel">Loading sales analytics...</div>
      ) : error ? (
        <div className="seller-alert error" role="alert">{error}</div>
      ) : data && (
        <>
          <div className="sales-metrics">
            {cards.map(([Icon, label, value]) => (
              <article className="sales-metric" key={label}>
                <Icon size={22} />
                <span>{label}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </div>

          <div className="sales-panel">
            <h3>Monthly sales</h3>
            <p>Confirmed order totals by month</p>

            {months.length ? (
              <div className="sales-chart-scroll">
                <div className="sales-chart" style={{
                  minWidth: Math.max(500, months.length * 42)
                }}>
                  {months.map(row => (
                    <div className="sales-chart-column" key={row.month}>
                      <div className="sales-bar-track">
                        <div
                          className="sales-bar"
                          style={{
                            height: `${Number(row.sales) / maxSales * 100}%`
                          }}
                          title={`${row.month}: ${money(row.sales, selectedCurrency)}`}
                          aria-label={`${row.month}: ${money(row.sales, selectedCurrency)}`}
                        />
                      </div>
                      <span>{row.month}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : <p>No sales recorded yet.</p>}
          </div>

          <div className="sales-details">
            <div className="sales-panel">
              <h3>Order status distribution</h3>
              <p>All currencies · {number(totalOrders)} orders</p>

              {statuses.length ? statuses.map(row => (
                <div className="sales-status" key={row.status}>
                  <div>
                    <span>{row.status}</span>
                    <strong>{number(row.total)}</strong>
                  </div>
                  <div className="sales-status-track">
                    <div style={{
                      width: `${Number(row.total) / Math.max(totalOrders, 1) * 100}%`
                    }} />
                  </div>
                </div>
              )) : <p>No orders recorded yet.</p>}
            </div>

            <div className="sales-panel">
              <h3>Top selling products</h3>
              <p>Ranked by units sold in confirmed orders</p>

              {(data.top_products || []).length
                ? data.top_products.map((product, index) => (
                  <div className="sales-product" key={product.id}>
                    <span className="sales-rank">{index + 1}</span>
                    <span>
                      {product.title}
                      <small>Product #{product.id}</small>
                    </span>
                    <strong>{number(product.units_sold)} units</strong>
                  </div>
                ))
                : <p>No product sales recorded yet.</p>
              }
            </div>
          </div>
        </>
      )}
    </section>
  )
}
