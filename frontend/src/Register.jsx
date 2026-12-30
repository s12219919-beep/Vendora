
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Mail,
  LockKeyhole,
  UserRound,
  Eye,
  EyeOff,
  CheckCircle
} from 'lucide-react'
import './App.css'
import './Auth.css'

function Register({ onClose, onLogin }) {
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    confirmPassword: ''
  })

  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const handleChange = event => {
    const { name, value } = event.target

    setForm(current => ({
      ...current,
      [name]: value
    }))
  }

  const handleSubmit = async event => {
    event.preventDefault()
    setError('')

    if (form.password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch('/api/customer/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          first_name: form.first_name,
          last_name: form.last_name,
          email: form.email,
          password: form.password
        })
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Registration failed')
      }

      setSuccess(true)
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
            YOUR JOURNEY STARTS HERE
          </span>

          <h1>
            New beginnings.
            <br />
            Endless <em>discoveries.</em>
          </h1>

          <p>
            Join Vendora and discover a curated world of
            shopping. Find your favorites, explore new stores
            and make every discovery yours.
          </p>

          <div className="seller-access-note">
            <span>02</span>
            <span>A WORLD OF GOOD FINDS AWAITS</span>
          </div>
        </div>

        <div className="seller-access-card customer-register-card">
          <span className="seller-access-card-label">
            BECOME PART OF VENDORA
          </span>

          <h2>
            Create your
            <br />
            <em>account.</em>
          </h2>

          <p className="seller-access-card-description">
            Your next favorite thing is waiting for you.
          </p>

          {success ? (
            <div className="customer-auth-success">
              <CheckCircle size={36} />

              <h3>Welcome to Vendora.</h3>

              <p>
                Your account has been created successfully.
                Sign in to begin your journey.
              </p>

              <button
                className="seller-access-submit"
                onClick={onLogin}
              >
                SIGN IN
                <ArrowUpRight size={18} />
              </button>
            </div>
          ) : (
            <>
              <form
                className="seller-access-form"
                onSubmit={handleSubmit}
              >
                <div className="customer-name-row">
                  <div className="customer-name-field">
                    <label htmlFor="first-name">
                      FIRST NAME
                    </label>

                    <div className="seller-access-input">
                      <UserRound size={17} />

                      <input
                        id="first-name"
                        type="text"
                        name="first_name"
                        placeholder="First name"
                        autoComplete="given-name"
                        value={form.first_name}
                        onChange={handleChange}
                        maxLength={60}
                        required
                      />
                    </div>
                  </div>

                  <div className="customer-name-field">
                    <label htmlFor="last-name">
                      LAST NAME
                    </label>

                    <div className="seller-access-input">
                      <UserRound size={17} />

                      <input
                        id="last-name"
                        type="text"
                        name="last_name"
                        placeholder="Last name"
                        autoComplete="family-name"
                        value={form.last_name}
                        onChange={handleChange}
                        maxLength={60}
                        required
                      />
                    </div>
                  </div>
                </div>

                <label htmlFor="register-email">
                  EMAIL ADDRESS
                </label>

                <div className="seller-access-input">
                  <Mail size={17} />

                  <input
                    id="register-email"
                    type="email"
                    name="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    value={form.email}
                    onChange={handleChange}
                    maxLength={190}
                    required
                  />
                </div>

                <label htmlFor="register-password">
                  PASSWORD
                </label>

                <div className="seller-access-input">
                  <LockKeyhole size={17} />

                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={handleChange}
                    minLength={8}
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

                <label htmlFor="confirm-password">
                  CONFIRM PASSWORD
                </label>

                <div className="seller-access-input">
                  <LockKeyhole size={17} />

                  <input
                    id="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    placeholder="Confirm your password"
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={handleChange}
                    required
                  />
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
                  {loading ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}
                  <ArrowUpRight size={18} />
                </button>
              </form>

              <div className="customer-auth-switch">
                <span>Already have an account?</span>

                <button onClick={onLogin}>
                  Sign in
                  <ArrowUpRight size={14} />
                </button>
              </div>
            </>
          )}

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

export default Register
