import { useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ShieldCheck,
  RefreshCw
} from 'lucide-react'
import './App.css'
import './AdminLogin.css'

function AdminLogin({ onClose, onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loginLock = useRef(false)

  const handleLogin = async event => {
    event.preventDefault()

    if (loginLock.current) {
      return
    }

    setError('')

    if (!email.trim() || !password) {
      setError('Please enter your email and password.')
      return
    }

    loginLock.current = true
    setLoading(true)

    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password
        })
      })

      const data = await response.json()

      if (response.status === 429) {
        const minutes = Math.max(
          1,
          Math.ceil((Number(data.retry_after) || 900) / 60)
        )

        throw new Error(
          `Too many login attempts. Please try again in ${minutes} minute(s).`
        )
      }

      if (
        !response.ok ||
        !data.success ||
        !data.token ||
        data.admin?.role !== 'admin'
      ) {
        throw new Error(
          data.message || 'Unable to sign in.'
        )
      }

      onLogin(data.admin, data.token)
    } catch (err) {
      setError(err.message)
    } finally {
      loginLock.current = false
      setLoading(false)
    }
  }

  return (
    <main className="admin-login-page">
      <header className="seller-access-header">
        <button
          className="seller-access-back"
          onClick={onClose}
          disabled={loading}
        >
          <ArrowLeft size={16} />
          Back to Vendora
        </button>

        <button
          className="seller-access-brand"
          onClick={onClose}
          disabled={loading}
        >
          vendora<span>.</span>
        </button>

        <span className="seller-access-label">
          ADMIN ACCESS
        </span>
      </header>

      <section className="admin-login-content">
        <div className="admin-login-intro">
          <div className="admin-login-eyebrow">
            <span />
            BEHIND THE MARKETPLACE
          </div>

          <h1>
            Manage with
            <em> confidence.</em>
          </h1>

          <p>
            One place to oversee your marketplace,
            monitor performance, and manage the
            Vendora experience.
          </p>

          <div className="admin-login-feature">
            <div className="admin-login-feature-icon">
              <ShieldCheck size={25} />
            </div>

            <div>
              <strong>Platform administration.</strong>

              <span>
                Dedicated access for authorized administrators.
              </span>
            </div>
          </div>

          <div className="admin-login-decoration">
            <div className="admin-login-orbit orbit-one" />
            <div className="admin-login-orbit orbit-two" />
            <div className="admin-login-monogram">V.</div>
            <span>THE ART OF MANAGING</span>
          </div>
        </div>

        <div className="admin-login-card">
          <div className="admin-login-card-icon">
            <ShieldCheck size={27} />
          </div>

          <span className="seller-access-card-label">
            ADMINISTRATOR PORTAL
          </span>

          <h2>
            Welcome <em>back.</em>
          </h2>

          <p className="admin-login-description">
            Sign in to access your administration dashboard.
          </p>

          {error && (
            <div
              className="seller-alert error"
              role="alert"
            >
              {error}
            </div>
          )}

          <form
            className="admin-login-form"
            onSubmit={handleLogin}
          >
            <label className="admin-login-field">
              Email address

              <div className="admin-login-input">
                <Mail size={18} />

                <input
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={event =>
                    setEmail(event.target.value)
                  }
                  autoComplete="username"
                  maxLength={190}
                  disabled={loading}
                  required
                />
              </div>
            </label>

            <label className="admin-login-field">
              Password

              <div className="admin-login-input">
                <LockKeyhole size={18} />

                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={event =>
                    setPassword(event.target.value)
                  }
                  autoComplete="current-password"
                  disabled={loading}
                  required
                />

                <button
                  type="button"
                  className="admin-login-password-toggle"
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
                    ? <EyeOff size={18} />
                    : <Eye size={18} />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              className="admin-login-submit"
              disabled={loading}
            >
              {loading
                ? 'SIGNING IN...'
                : 'SIGN IN TO DASHBOARD'}

              {loading ? (
                <RefreshCw
                  size={18}
                  className="spin"
                />
              ) : (
                <ArrowUpRight size={19} />
              )}
            </button>
          </form>

          <button
            className="admin-login-back"
            onClick={onClose}
            disabled={loading}
          >
            <ArrowLeft size={15} />
            Return to marketplace
          </button>
        </div>
      </section>

      <footer className="seller-access-bottom">
        <span>
          VENDORA — THE ART OF DISCOVERING
        </span>

        <span>
          Marketplace Administration
        </span>
      </footer>
    </main>
  )
}

export default AdminLogin