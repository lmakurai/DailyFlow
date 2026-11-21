const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    const detail =
      data.detail ||
      data.message ||
      'The request could not be completed.'

    throw new Error(
      typeof detail === 'string' ? detail : JSON.stringify(detail)
    )
  }

  return data
}

export async function registerUserWithUsername({
  email,
  password,
  username,
}) {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      username,
    }),
  })
}

export async function getCurrentUser(token) {
  return request('/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export async function updateUsername(token, username) {
  return request('/me/username', {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ username }),
  })
}