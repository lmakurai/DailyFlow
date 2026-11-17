const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'


// CENTRAL FUNCTION FOR COMMUNICATING WITH FASTAPI

async function apiRequest(endpoint, options = {}, token = null) {
  // Automatically pull token from localStorage if not explicitly passed
  const activeToken = token || localStorage.getItem('token') || localStorage.getItem('access_token')

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  })

  const responseText = await response.text()
  let data = null

  if (responseText) {
    try {
      data = JSON.parse(responseText)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      data?.message ||
      `Request failed with status ${response.status}.`
    )
  }

  return data
}


// USER

export function getCurrentUser(token) {
  return apiRequest('/me', {}, token)
}


// TASK RETRIEVAL

export function getTodayTasks(token) {
  return apiRequest('/today', {}, token)
}

export function getMyTasks(token) {
  return apiRequest('/my-tasks', {}, token)
}


// COMPLETED TASK HISTORY

export function getCompletedHistory(token, range = 'today', startDate = '', endDate = '') {
  const params = new URLSearchParams()
  if (range) params.append('range', range)
  if (startDate) params.append('start_date', startDate)
  if (endDate) params.append('end_date', endDate)

  const query = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/history${query}`, {}, token)
}


// WEEKLY REVIEW SUMMARY

export function getWeeklyReview(token) {
  return apiRequest('/review/weekly', {}, token)
}


// STANDARD TASKS

export function createTask(token, taskData) {
  return apiRequest(
    '/tasks',
    {
      method: 'POST',
      body: JSON.stringify(taskData),
    },
    token
  )
}

export function updateTask(token, taskId, taskData) {
  return apiRequest(
    `/tasks/${taskId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(taskData),
    },
    token
  )
}


// UPDATE TASK RECURRENCE

export function updateTaskRecurrence(token, taskId, taskData) {
  return apiRequest(
    `/tasks/${taskId}/recurrence`,
    {
      method: 'PUT',
      body: JSON.stringify(taskData),
    },
    token
  )
}

export function pauseTask(token, taskId) {
  return apiRequest(
    `/tasks/${taskId}/pause`,
    { method: 'PATCH' },
    token
  )
}

export function resumeTask(token, taskId) {
  return apiRequest(
    `/tasks/${taskId}/resume`,
    { method: 'PATCH' },
    token
  )
}

export function archiveTask(token, taskId) {
  return apiRequest(
    `/tasks/${taskId}/archive`,
    { method: 'PATCH' },
    token
  )
}

export function unarchiveTask(token, taskId) {
  return apiRequest(
    `/tasks/${taskId}/unarchive`,
    { method: 'PATCH' },
    token
  )
}

export function deleteTask(token, taskId) {
  return apiRequest(
    `/tasks/${taskId}`,
    { method: 'DELETE' },
    token
  )
}


// TASK OCCURRENCES

export function startOccurrence(token, occurrenceId) {
  return apiRequest(
    `/occurrences/${occurrenceId}/start`,
    { method: 'PATCH' },
    token
  )
}

export function completeOccurrence(token, occurrenceId) {
  return apiRequest(
    `/occurrences/${occurrenceId}/complete`,
    { method: 'PATCH' },
    token
  )
}

export function undoOccurrence(token, occurrenceId) {
  return apiRequest(
    `/occurrences/${occurrenceId}/incomplete`,
    { method: 'PATCH' },
    token
  )
}

export function updateOccurrenceReminder(token, occurrenceId, reminderTime) {
  return apiRequest(
    `/occurrences/${occurrenceId}/reminder`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        reminder_time: reminderTime,
      }),
    },
    token
  )
}


// RECURRING TASKS

export function createRecurringTask(token, recurringData) {
  return apiRequest(
    '/recurring-tasks',
    {
      method: 'POST',
      body: JSON.stringify(recurringData),
    },
    token
  )
}

export function generateRecurringOccurrences(token, occurrenceDate = null) {
  const query = occurrenceDate
    ? `?occurrence_date=${encodeURIComponent(occurrenceDate)}`
    : ''

  return apiRequest(
    `/recurring-tasks/generate${query}`,
    { method: 'POST' },
    token
  )
}


// ROLLOVER

export function rolloverTasks(token) {
  return apiRequest(
    '/rollover',
    { method: 'POST' },
    token
  )
}


// TELEGRAM

export function createTelegramLink(token) {
  return apiRequest(
    '/telegram/link',
    { method: 'POST' },
    token
  )
}

export function testTelegramMessage(token) {
  return apiRequest(
    '/telegram/test',
    { method: 'POST' },
    token
  )
}


// AUTHENTICATION

export function loginUser(credentials) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: credentials.email,
      password: credentials.password,
    }),
  })
}

export function registerUser(credentials) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: credentials.email,
      password: credentials.password,
    }),
  })
}

export async function googleAuth(idToken) {
  const data = await apiRequest('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ token: idToken }),
  })
  
  // Save the access token automatically upon successful Google login
  if (data?.access_token) {
    localStorage.setItem('token', data.access_token)
  }
  return data
}