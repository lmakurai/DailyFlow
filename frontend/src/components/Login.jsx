import { useState } from 'react'
import { loginUser } from '../services/api'
import { registerUserWithUsername } from '../services/profileApi'
import '../login.css'

function Login({ onLogin }) {
  const [isRegistering, setIsRegistering] = useState(false)
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    const cleanEmail = email.trim()
    const cleanUsername = username.trim().toLowerCase()

    if (!cleanEmail || !password) {
      setError('Please enter your email and password.')
      return
    }

    if (isRegistering) {
      if (!cleanUsername) {
        setError('Please choose a username.')
        return
      }

      if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUsername)) {
        setError('Username must be 3–24 characters and contain only letters, numbers, or underscores.')
        return
      }
    }

    try {
      setLoading(true)

      if (isRegistering) {
        await registerUserWithUsername({
          email: cleanEmail,
          password,
          username: cleanUsername,
        })
      }

      const data = await loginUser({
        email: cleanEmail,
        password,
      })

      onLogin(data, rememberMe)
    } catch (err) {
      setError(
        err.message ||
        'Authentication failed. Please check your details and try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  function toggleMode(registering) {
    setIsRegistering(registering)
    setError('')
    setUsername('')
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
              ? 'Choose a username and start organizing your tasks.'
              : 'Sign in to continue to your dashboard.'}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {isRegistering && (
            <div className="login-field">
              <label htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                placeholder="Choose a username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9_]{3,24}"
                title="Use 3–24 letters, numbers, or underscores."
                required
              />
              <small style={{ display: 'block', marginTop: '6px', color: 'var(--color-muted)', fontSize: '12px' }}>
                3–24 characters. Letters, numbers and underscores only.
              </small>
            </div>
          )}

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
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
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
                onClick={() => toggleMode(false)}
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
                onClick={() => toggleMode(true)}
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
