import { useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  Store,
  Globe,
  CreditCard,
  CheckCircle2,
  RefreshCw
} from 'lucide-react'

import './App.css'
import './Auth.css'
import './SellerRegister.css'

const countries = [
  ['PS', 'Palestine'],
  ['JO', 'Jordan'],
  ['SA', 'Saudi Arabia'],
  ['AE', 'United Arab Emirates'],
  ['EG', 'Egypt'],
  ['TR', 'Türkiye'],
  ['US', 'United States'],
  ['GB', 'United Kingdom'],
  ['DE', 'Germany'],
  ['FR', 'France'],
  ['IN', 'India']
]

const currencies = [
  ['ILS', 'ILS — Israeli Shekel'],
  ['USD', 'USD — US Dollar'],
  ['EUR', 'EUR — Euro'],
  ['JOD', 'JOD — Jordanian Dinar'],
  ['GBP', 'GBP — British Pound'],
  ['AED', 'AED — UAE Dirham'],
  ['SAR', 'SAR — Saudi Riyal'],
  ['EGP', 'EGP — Egyptian Pound'],
  ['TRY', 'TRY — Turkish Lira'],
  ['INR', 'INR — Indian Rupee']
]

function SellerRegister({ onClose, onBack }) {
  const [form, setForm] = useState({
    store_name: '',
    email: '',
    password: '',
    country_code: 'PS',
    currency: 'ILS'
  })

  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [createdStore, setCreatedStore] = useState(null)
  const [registeredEmail, setRegisteredEmail] = useState('')

  const submitLock = useRef(false)

  const updateField = (field, value) => {
    setForm(previous => ({
      ...previous,
      [field]: value
    }))
  }

  const handleSubmit = async event => {
    event.preventDefault()

    if (submitLock.current) return

    setError('')

    if (!form.store_name.trim()) {
      setError('Please enter your store name.')
      return
    }

    if (
      form.password.length < 8 ||
      new TextEncoder().encode(form.password).length > 72
    ) {
      setError('Password must have at least 8 characters and at most 72 bytes.')
      return
    }

    if (form.password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    submitLock.current = true
    setLoading(true)

    try {
      const response = await fetch('/api/seller/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...form,
          email: form.email.trim(),
          store_name: form.store_name.trim()
        })
      })

      const data = await response.json()

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Failed to create your store.'
        )
      }

      setCreatedStore(data.store)
      setRegisteredEmail(data.seller.email)

      setForm(previous => ({
        ...previous,
        password: ''
      }))

      setConfirmPassword('')

    } catch (err) {
      setError(err.message)
    } finally {
      submitLock.current = false
      setLoading(false)
    }
  }

  return (
    <main className="seller-access-page seller-register-page">

      <header className="seller-access-header">

        <button
          className="seller-access-back"
          onClick={onClose}
          disabled={loading}
        >
          <ArrowLeft size={16} />
          Back to storefront
        </button>

        <button
          className="seller-access-brand"
          onClick={onClose}
          disabled={loading}
        >
          vendora<span>.</span>
        </button>

        <span className="seller-access-label">
          SELLER ACCESS
        </span>

      </header>

      <section className="seller-access-content">

        <div className="seller-access-intro">

          <span className="seller-access-kicker">
            YOUR BUSINESS
          </span>

          <h1>
            Your vision.
            <br />
            Your <em>own store.</em>
          </h1>

          <p>
            Build your storefront and bring your collection
            to customers across Vendora.
          </p>

        </div>

        <div className="seller-access-card">

          {createdStore ? (
            <div className="seller-register-confirmation">

              <div className="seller-register-success-icon">
                <CheckCircle2 size={42} />
              </div>

              <h2>
                Store <em>created.</em>
              </h2>

              <div className="seller-register-store-card">

                <Store size={25} />

                <div>
                  <strong>{createdStore.name}</strong>

                  <span>
                    Store #{createdStore.id}
                  </span>
                </div>

              </div>

              <span
                className="seller-register-pending"
                role="status"
              >
                Pending approval
              </span>

              <p>
                Your account will be available once approved.
              </p>

              <button
                className="seller-access-submit"
                onClick={() => onBack(registeredEmail)}
              >
                BACK TO SIGN IN
                <ArrowUpRight size={18} />
              </button>

            </div>
          ) : (
            <>

              <h2>
                Create your
                <br />
                <em>store.</em>
              </h2>

              <form
                className="seller-access-form"
                onSubmit={handleSubmit}
              >

                <label htmlFor="register-store-name">
                  STORE NAME
                </label>

                <div className="seller-access-input">

                  <Store size={17} />

                  <input
                    id="register-store-name"
                    value={form.store_name}
                    onChange={event =>
                      updateField(
                        'store_name',
                        event.target.value
                      )
                    }
                    placeholder="Enter your store name"
                    maxLength={120}
                    required
                    disabled={loading}
                  />

                </div>

                <label htmlFor="register-seller-email">
                  EMAIL ADDRESS
                </label>

                <div className="seller-access-input">

                  <Mail size={17} />

                  <input
                    id="register-seller-email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={event =>
                      updateField('email', event.target.value)
                    }
                    placeholder="seller@example.com"
                    maxLength={190}
                    required
                    disabled={loading}
                  />

                </div>

                <label htmlFor="register-country">
                  COUNTRY
                </label>

                <div className="seller-access-input seller-register-select">

                  <Globe size={17} />

                  <select
                    id="register-country"
                    value={form.country_code}
                    onChange={event =>
                      updateField(
                        'country_code',
                        event.target.value
                      )
                    }
                    required
                    disabled={loading}
                  >

                    {countries.map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}

                  </select>

                </div>

                <label htmlFor="register-currency">
                  STORE CURRENCY
                </label>

                <div className="seller-access-input seller-register-select">

                  <CreditCard size={17} />

                  <select
                    id="register-currency"
                    value={form.currency}
                    onChange={event =>
                      updateField(
                        'currency',
                        event.target.value
                      )
                    }
                    required
                    disabled={loading}
                  >

                    {currencies.map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}

                  </select>

                </div>

                <label htmlFor="register-seller-password">
                  PASSWORD
                </label>

                <div className="seller-access-input">

                  <LockKeyhole size={17} />

                  <input
                    id="register-seller-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={event =>
                      updateField(
                        'password',
                        event.target.value
                      )
                    }
                    placeholder="Create a password"
                    minLength={8}
                    maxLength={72}
                    required
                    disabled={loading}
                  />

                  <button
                    type="button"
                    className="seller-access-toggle"
                    onClick={() =>
                      setShowPassword(value => !value)
                    }
                    aria-label="Toggle password visibility"
                  >
                    {showPassword
                      ? <EyeOff size={17} />
                      : <Eye size={17} />}
                  </button>

                </div>

                <label htmlFor="register-confirm-password">
                  CONFIRM PASSWORD
                </label>

                <div className="seller-access-input">

                  <LockKeyhole size={17} />

                  <input
                    id="register-confirm-password"
                    type={
                      showConfirmPassword
                        ? 'text'
                        : 'password'
                    }
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={event =>
                      setConfirmPassword(event.target.value)
                    }
                    placeholder="Confirm your password"
                    required
                    disabled={loading}
                  />

                  <button
                    type="button"
                    className="seller-access-toggle"
                    onClick={() =>
                      setShowConfirmPassword(value => !value)
                    }
                    aria-label="Toggle password visibility"
                  >
                    {showConfirmPassword
                      ? <EyeOff size={17} />
                      : <Eye size={17} />}
                  </button>

                </div>

                {error && (
                  <div
                    className="seller-alert error"
                    role="alert"
                  >
                    {error}
                  </div>
                )}

                <button
                  className="seller-access-submit"
                  type="submit"
                  disabled={loading}
                >
                  {loading
                    ? 'CREATING YOUR STORE...'
                    : 'CREATE STORE'}

                  {loading
                    ? <RefreshCw className="spin" size={18} />
                    : <ArrowUpRight size={18} />}
                </button>

              </form>

              <div className="seller-register-switch">

                <span>Already have an account?</span>

                <button
                  onClick={() => onBack()}
                  disabled={loading}
                >
                  Sign in
                  <ArrowUpRight size={15} />
                </button>

              </div>

            </>
          )}

        </div>

      </section>

      <footer className="seller-access-bottom">

        <span>
          VENDORA — THE ART OF DISCOVERING
        </span>

        <span>
          Your business, all in one place.
        </span>

      </footer>

    </main>
  )
}

export default SellerRegister