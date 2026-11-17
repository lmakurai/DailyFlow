import { useState } from 'react'
import { loginUser, registerUser } from '../services/api'
import '../login.css'

function Login({ onLogin }) {
  const [isRegistering, setIsRegistering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (!email.trim() || !password) {
      setError('Please enter your email and password.')
      return
    }

    try {
      setLoading(true)

      if (isRegistering) {
        await registerUser({ email: email.trim(), password })
      }

      const data = await loginUser({ email: email.trim(), password })
      onLogin(data, rememberMe)
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.message ||
        'Authentication failed. Please check your credentials.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <div className="login-logo">D</div>
          <h1>Daily Flow</h1>
          <p>Your day. Your priorities. Your flow.</p>
        </div>

        <div className="login-heading">
          <h2>{isRegistering ? 'Create your account' : 'Welcome back'}</h2>
          <p>
            {isRegistering
              ? 'Start organizing your tasks with Daily Flow.'
              : 'Sign in to continue to your dashboard.'}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="login-field">
            <label htmlFor="password">Password</label>
            <div className="password-wrapper">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isRegistering ? 'new-password' : 'current-password'}
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {!isRegistering && (
            <label
              className="login-remember"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '9px',
                margin: '2px 0 18px',
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
                style={{ width: 'auto', margin: 0, accentColor: '#C65D21' }}
              />
              Remember me
            </label>
          )}

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="login-submit"
            disabled={loading}
          >
            {loading
              ? (isRegistering ? 'Creating account...' : 'Signing in...')
              : (isRegistering ? 'Create account' : 'Sign in')}
          </button>
        </form>

        <div className="login-footer-toggle" style={{ marginTop: '20px' }}>
          {isRegistering ? (
            <p>
              Already have an account?{' '}
              <button
                type="button"
                className="footer-toggle-btn"
                onClick={() => { setIsRegistering(false); setError('') }}
              >
                Sign in
              </button>
            </p>
          ) : (
            <p>
              Don't have an account?{' '}
              <button
                type="button"
                className="footer-toggle-btn"
                onClick={() => { setIsRegistering(true); setError('') }}
              >
                Create one
              </button>
            </p>
          )}
        </div>
      </section>
    </main>
  )
}

export default Login
