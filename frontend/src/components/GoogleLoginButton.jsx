import { GoogleLogin } from '@react-oauth/google'
import { googleAuth } from '../services/api'

export default function GoogleLoginButton({ onLogin }) {
  const handleSuccess = async (credentialResponse) => {
    try {
      const data = await googleAuth(credentialResponse.credential)
      
      // Save token to localStorage just in case
      const token = data.access_token || credentialResponse.credential
      localStorage.setItem('token', token)

      if (onLogin) {
        onLogin({ ...data, access_token: token })
      }
    } catch (err) {
      console.error('Google authentication failed on backend:', err.response?.data || err.message)
    }
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
      <GoogleLogin
        onSuccess={handleSuccess}
        onError={() => console.error('Google Sign-In Failed')}
        useOneTap={false}
      />
    </div>
  )
}