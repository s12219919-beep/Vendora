
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff
} from 'lucide-react'
import './App.css'
import './Auth.css'

function Login({ onClose, onRegister, onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async event => {
    event.preventDefault()
    setLoading(true)
    setError('')

    try {
      const response = await fetch('/api/customer/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Login failed')
      }

      onLogin(data.customer, data.token)
    } catch (err) {
      setError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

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

        <span className="seller-access-label">
          CUSTOMER ACCESS
        </span>
      </header>

      <section className="seller-access-content">
        <div className="seller-access-intro">
          <span className="seller-access-kicker">
            THE ART OF SHOPPING
          </span>

          <h1>
            Your world.
            <br />
            Your <em>next discovery.</em>
          </h1>

          <p>
            Discover thoughtfully selected products and find
            something special in every collection.
            One account, endless possibilities.
          </p>

          <div className="seller-access-note">
            <span>01</span>
            <span>YOUR WORLD, ALL IN ONE PLACE</span>
          </div>
        </div>

        <div className="seller-access-card">
          <span className="seller-access-card-label">
            WELCOME BACK
          </span>

          <h2>
            Sign in to your
            <br />
            <em>account.</em>
          </h2>

          <p className="seller-access-card-description">
            Enter your account details to continue.
          </p>

          <form
            className="seller-access-form"
            onSubmit={handleSubmit}
          >
            <label htmlFor="customer-email">
              EMAIL ADDRESS
            </label>

            <div className="seller-access-input">
              <Mail size={17} />

              <input
                id="customer-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={event => setEmail(event.target.value)}
                required
              />
            </div>

            <label htmlFor="customer-password">
              PASSWORD
            </label>

            <div className="seller-access-input">
              <LockKeyhole size={17} />

              <input
                id="customer-password"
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
                {showPassword
                  ? <EyeOff size={17} />
                  : <Eye size={17} />}
              </button>
            </div>

            {error && (
              <div className="seller-alert error" role="alert">
                {error}
              </div>
            )}

            <button
              className="seller-access-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? 'PLEASE WAIT...' : 'SIGN IN'}
              <ArrowUpRight size={18} />
            </button>
          </form>

          <div className="customer-auth-switch">
            <span>New to Vendora?</span>

            <button onClick={onRegister}>
              Create an account
              <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="seller-access-footer">
            <LockKeyhole size={14} />
            SECURE CUSTOMER PORTAL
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

export default Login
