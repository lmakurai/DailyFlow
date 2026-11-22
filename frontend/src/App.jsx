import { useEffect, useRef, useState } from 'react'
import './App.css'
import './PWAInstall.css'
import Login from './components/Login'
import { getCurrentUser, updateUsername } from './services/profileApi'
import { GoogleOAuthProvider } from '@react-oauth/google'

import {
  getTodayTasks,
  getMyTasks,
  completeOccurrence,
  undoOccurrence,
  startOccurrence,
  createTask,
  updateTaskRecurrence,
  pauseTask,
  resumeTask,
  archiveTask,
  unarchiveTask,
  deleteTask,
  createTelegramLink,
  testTelegramMessage,
  createRecurringTask,
  rolloverTasks,
  getCompletedHistory,
  getWeeklyReview,
} from './services/api'


// MOTIVATIONAL QUOTES

const motivationalQuotes = [
  'Small, consistent actions turn intention into progress.',
  'You do not need to do everything today. Just do what matters.',
  'Progress is built through the things you do consistently.',
  'Focus on the next step, not the entire staircase.',
  'Discipline is choosing what matters over what feels easy.',
  'A productive day begins with a deliberate decision.',
  'Your future is shaped by what you do with today.',
  'Start where you are. Use what you have. Keep moving.',
]


// CONGRATULATORY COMPLETION MESSAGES

const successMessages = [
  "Congrats, champ! You did it. Let's get to that next task!",
  "Crushed it! Keep that momentum going. 🚀",
  "One step closer to your goals! ⭐",
  "Task completed! You're on fire today. 🔥",
  "Consistency is your superpower. Well done! ✨",
  "Boom! Another one checked off the list. 🎉",
]

function getRandomSuccessMessage() {
  const index = Math.floor(Math.random() * successMessages.length)
  return successMessages[index]
}


function getDailyQuote() {
  const today = new Date()

  const quoteIndex = (
    today.getFullYear() * 10000 +
    (today.getMonth() + 1) * 100 +
    today.getDate()
  ) % motivationalQuotes.length

  return motivationalQuotes[quoteIndex]
}


function getGreeting() {
  const hour = new Date().getHours()

  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'

  return 'Good evening'
}


// WEB AUDIO API SUCCESS CHIME
function playSuccessChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return

    const ctx = new AudioContext()
    const now = ctx.currentTime

    // Note 1 (E5)
    const osc1 = ctx.createOscillator()
    const gain1 = ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(659.25, now)

    gain1.gain.setValueAtTime(0.12, now)
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25)

    osc1.connect(gain1)
    gain1.connect(ctx.destination)

    osc1.start(now)
    osc1.stop(now + 0.25)

    // Note 2 (B5)
    const osc2 = ctx.createOscillator()
    const gain2 = ctx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(987.77, now + 0.08)

    gain2.gain.setValueAtTime(0.12, now + 0.08)
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.4)

    osc2.connect(gain2)
    gain2.connect(ctx.destination)

    osc2.start(now + 0.08)
    osc2.stop(now + 0.4)
  } catch (e) {
    // Ignore audio context errors
  }
}


// NORMALIZE POSTGRESQL TIME VALUES

function formatReminderTime(value) {
  if (!value) return ''

  return String(value).slice(0, 5)
}


// GET THE RECURRENCE RULE FROM THE TASK RELATIONSHIP

function getRecurrenceRule(task) {
  const rule = task?.recurrence_rule

  if (Array.isArray(rule)) return rule[0] || null

  return rule || null
}


// FORMAT DATE FOR DISPLAY

function formatScheduledDate(value) {
  if (!value) return ''

  const parts = value.split('-')

  if (parts.length !== 3) return value

  const date = new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    Number(parts[2])
  )

  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}


// DATA FORMATTERS

function formatTasks(occurrences) {
  return (occurrences || []).map((occurrence) => {
    const task = occurrence.task || {}
    const recurrenceRule = getRecurrenceRule(task)

    return {
      id: occurrence.id,
      occurrenceId: occurrence.id,
      taskId: task.id,
      title: task.title,
      description: task.description || 'No description added.',
      completed: occurrence.is_completed,
      startedAt: occurrence.started_at || null,
      priority:
        (task.priority || 'normal').charAt(0).toUpperCase() +
        (task.priority || 'normal').slice(1),
      reminderTime: formatReminderTime(task.reminder_time),
      reminderDate: task.reminder_date || '',
      reminderAt: occurrence.reminder_at || null,
      hasReminderOverride: occurrence.has_reminder_override || false,
      isRecurring: Boolean(task.is_recurring || recurrenceRule),
      frequency: recurrenceRule?.frequency || 'daily',
      weekdays: recurrenceRule?.weekdays || [1, 2, 3, 4, 5],
      startsOn: recurrenceRule?.starts_on || getLocalDateString(),
      endsOn: recurrenceRule?.ends_on || '',
    }
  })
}


function formatTaskDefinitions(tasks) {
  return (tasks || []).map((task) => {
    const recurrenceRule = getRecurrenceRule(task)

    return {
      taskId: task.id,
      title: task.title,
      description: task.description || 'No description added.',
      priority:
        (task.priority || 'normal').charAt(0).toUpperCase() +
        (task.priority || 'normal').slice(1),
      isActive: task.is_active,
      archivedAt: task.archived_at,
      wasActiveBeforeArchive: task.was_active_before_archive,
      reminderTime: formatReminderTime(task.reminder_time),
      reminderDate: task.reminder_date || '',
      isRecurring: Boolean(task.is_recurring || recurrenceRule),
      frequency: recurrenceRule?.frequency || 'daily',
      weekdays: recurrenceRule?.weekdays || [1, 2, 3, 4, 5],
      startsOn: recurrenceRule?.starts_on || getLocalDateString(),
      endsOn: recurrenceRule?.ends_on || '',
    }
  })
}


function formatArchiveDate(value) {
  if (!value) return ''

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}


// PWA INSTALLATION GUIDANCE

function getInstallInstructions() {
  const userAgent = navigator.userAgent || ''
  const isIOS = /iPad|iPhone|iPod/.test(userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isAndroid = /Android/i.test(userAgent)

  if (isIOS) {
    return {
      title: 'Install on iPhone or iPad',
      steps: [
        'Open DailyFlow in your browser (Safari is recommended).',
        'Tap the Share button.',
        'Choose “Add to Home Screen”.',
        'Tap “Add” to finish.',
      ],
    }
  }

  if (isAndroid) {
    return {
      title: 'Install on Android',
      steps: [
        'Open DailyFlow in Chrome.',
        'Tap the three-dot menu in the browser.',
        'Choose “Install app” or “Add to Home screen”.',
        'Follow the confirmation prompt.',
      ],
    }
  }

  if (/Edg/i.test(userAgent)) {
    return {
      title: 'Install in Microsoft Edge',
      steps: [
        'Open the Edge menu.',
        'Choose “Apps”, then “Install this site as an app” (if shown).',
        'Confirm the installation.',
      ],
    }
  }

  if (/Chrome|CriOS/i.test(userAgent)) {
    return {
      title: 'Install in Google Chrome',
      steps: [
        'Look for the install icon at the right side of the address bar.',
        'If it is not there, open the three-dot menu.',
        'Choose “Install DailyFlow” or “Save and share” → “Install page as app”, if shown.',
      ],
    }
  }

  return {
    title: 'Install DailyFlow',
    steps: [
      'Open DailyFlow in a browser that supports installing web apps, such as Chrome or Edge.',
      'Open the browser menu or address-bar install control.',
      'Choose the option to install or add the site to your home screen, if available.',
    ],
  }
}


// SIDEBAR

function Sidebar({
  activeView,
  onViewChange,
  onLogout,
  isOpen,
  onClose,
  scheduledCount,
  pausedCount,
  archivedCount,
  isAppInstalled,
  canInstall,
  installHelpOpen,
  installInstructions,
  onInstallClick,
  onToggleInstallHelp,
}) {
  const [vaultOpen, setVaultOpen] = useState(
    ['scheduled', 'paused', 'archived'].includes(activeView)
  )
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)

  const isVaultView = ['scheduled', 'paused', 'archived'].includes(activeView)

  useEffect(() => {
    if (isVaultView) {
      setVaultOpen(true)
    }
  }, [isVaultView])

  useEffect(() => {
    if (!isOpen) {
      setProfileMenuOpen(false)
    }
  }, [isOpen])

  function navigateTo(view) {
    setProfileMenuOpen(false)
    onViewChange(view)
    onClose()
  }

  return (
    <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
      <div className="brand">
        <span className="brand-mark">D</span>
        <span>Daily Flow</span>
      </div>

      <div className="sidebar-label">WORKSPACE</div>

      <nav className="navigation">
        <button
          type="button"
          className={`nav-link ${activeView === 'dashboard' ? 'active' : ''}`}
          onClick={() => navigateTo('dashboard')}
          style={{
            background: 'none',
            border: 'none',
            width: '100%',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <span className="nav-icon">⌂</span>
          Dashboard
        </button>

        {/* COMPLETED HISTORY */}
        <button
          type="button"
          className={`nav-link ${activeView === 'history' ? 'active' : ''}`}
          onClick={() => navigateTo('history')}
          style={{
            background: 'none',
            border: 'none',
            width: '100%',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <span className="nav-icon">🕒</span>
          Tasks History
        </button>

        {/* WEEKLY REVIEW */}
        <button
          type="button"
          className={`nav-link ${activeView === 'weekly' ? 'active' : ''}`}
          onClick={() => navigateTo('weekly')}
          style={{
            background: 'none',
            border: 'none',
            width: '100%',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <span className="nav-icon">📊</span>
          Weekly Review
        </button>

        {/* TASK VAULT */}

        <div className={`task-vault ${isVaultView ? 'task-vault-active' : ''}`}>
          <button
            type="button"
            className={`nav-link task-vault-toggle ${isVaultView ? 'active' : ''}`}
            onClick={() => setVaultOpen((open) => !open)}
            aria-expanded={vaultOpen}
            aria-controls="task-vault-submenu"
            style={{
              background: 'none',
              border: 'none',
              width: '100%',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <span className="nav-icon">▣</span>
            <span className="task-vault-label">Task Vault</span>
            <span className={`task-vault-chevron ${vaultOpen ? 'expanded' : ''}`}>
              ▾
            </span>
          </button>

          <div
            id="task-vault-submenu"
            className={`task-vault-submenu ${vaultOpen ? 'task-vault-submenu-open' : ''}`}
            aria-hidden={!vaultOpen}
          >
            <button
              type="button"
              className={`nav-link task-vault-item ${activeView === 'scheduled' ? 'active' : ''}`}
              onClick={() => navigateTo('scheduled')}
              tabIndex={vaultOpen ? 0 : -1}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="nav-icon">◷</span>
                Scheduled Tasks
              </span>
              {scheduledCount > 0 && (
                <span className="sidebar-badge">{scheduledCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`nav-link task-vault-item ${activeView === 'paused' ? 'active' : ''}`}
              onClick={() => navigateTo('paused')}
              tabIndex={vaultOpen ? 0 : -1}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="nav-icon">Ⅱ</span>
                Paused Tasks
              </span>
              {pausedCount > 0 && (
                <span className="sidebar-badge">{pausedCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`nav-link task-vault-item ${activeView === 'archived' ? 'active' : ''}`}
              onClick={() => navigateTo('archived')}
              tabIndex={vaultOpen ? 0 : -1}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="nav-icon">▤</span>
                Archived Tasks
              </span>
              {archivedCount > 0 && (
                <span className="sidebar-badge">{archivedCount}</span>
              )}
            </button>
          </div>
        </div>

        <button
          type="button"
          className={`nav-link ${activeView === 'settings' ? 'active' : ''}`}
          onClick={() => navigateTo('settings')}
          style={{
            background: 'none',
            border: 'none',
            width: '100%',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <span className="nav-icon">⚙</span>
          Settings
        </button>
      </nav>

      {!isAppInstalled && (
        <section className="pwa-install-section" aria-label="Install DailyFlow">
          <button
            type="button"
            className="pwa-install-button"
            onClick={onInstallClick}
            aria-expanded={installHelpOpen}
            aria-controls="pwa-install-help"
          >
            <span className="pwa-install-icon" aria-hidden="true">↓</span>
            <span>Install DailyFlow</span>
          </button>

          {installHelpOpen && (
            <div className="pwa-install-help" id="pwa-install-help">
              <div className="pwa-install-help-heading">
                <strong>{installInstructions.title}</strong>
                <button
                  type="button"
                  className="pwa-install-help-close"
                  onClick={onToggleInstallHelp}
                  aria-label="Close installation instructions"
                >
                  ×
                </button>
              </div>
              <ol>
                {installInstructions.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {!canInstall && (
                <p className="pwa-install-note">
                  The browser has not provided its one-tap install option. These steps let you install manually when your browser supports it.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      <div className="sidebar-bottom">
        <div className="profile-card" style={{ position: 'relative' }}>
          <div className="profile-avatar">LM</div>

          <div className="profile-details">
            <strong>My Workspace</strong>
            <span>Personal account</span>
          </div>

          <button
            type="button"
            className="profile-menu"
            aria-label="Workspace options"
            aria-expanded={profileMenuOpen}
            onClick={() => setProfileMenuOpen((open) => !open)}
            style={{
              background: profileMenuOpen ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: '6px',
            }}
          >
            •••
          </button>

          {profileMenuOpen && (
            <div
              role="menu"
              style={{
                position: 'absolute',
                bottom: 'calc(100% + 6px)',
                right: '0',
                background: 'var(--color-surface, #161d2b)',
                border: '1px solid var(--color-border, rgba(255, 255, 255, 0.14))',
                borderRadius: '8px',
                padding: '4px',
                zIndex: 30,
                minWidth: '116px',
                boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false)
                  onLogout()
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  background: 'transparent',
                  border: 'none',
                  color: '#f87171',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}


// SUMMARY CARD

function SummaryCard({ label, value, detail, accent }) {
  return (
    <div className={`summary-card ${accent}`}>
      <div className="summary-card-top">
        <span>{label}</span>
        <span className="summary-indicator" />
      </div>

      <strong>{value}</strong>
      <p>{detail}</p>
    </div>
  )
}


// TASK ACTION DROPDOWN

function TaskActionsMenu({ actions, disabled = false }) {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return

    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) {
        setIsOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  function handleAction(action) {
    setIsOpen(false)
    action.onClick()
  }

  return (
    <div
      className={`task-actions-menu ${isOpen ? 'is-open' : ''}`}
      ref={menuRef}
    >
      <button
        type="button"
        className="task-actions-trigger"
        aria-label="Task actions"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span aria-hidden="true">⋮</span>
      </button>

      {isOpen && (
        <div className="task-actions-dropdown" role="menu">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={`task-action-option ${action.danger ? 'danger' : ''}`}
              onClick={() => handleAction(action)}
              disabled={disabled}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}


// TASK COMPLETION FEEDBACK

function CompletionFeedback({ feedback, onClose }) {
  if (!feedback) return null

  return (
    <div
      className={`completion-toast ${
        feedback.type === 'success'
          ? 'completion-toast-success'
          : 'completion-toast-neutral'
      }`}
      role="status"
      aria-live="polite"
    >
      {feedback.type === 'success' && (
        <span className="confetti-burst" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => (
            <span
              key={index}
              className={`confetti-piece confetti-piece-${index + 1}`}
            />
          ))}
        </span>
      )}

      <span className="completion-toast-icon" aria-hidden="true">
        {feedback.type === 'success' ? '✓' : '↶'}
      </span>

      <span className="completion-toast-message">
        {feedback.message}
      </span>

      <button
        type="button"
        className="completion-toast-close"
        onClick={onClose}
        aria-label="Dismiss completion message"
      >
        ×
      </button>
    </div>
  )
}


// ACTIVE TASK ITEM

function TaskItem({
  task,
  onToggle,
  onStart,
  onEdit,
  onPause,
  onArchive,
  onDelete,
  isUpdating,
  completionFeedback,
  onCloseCompletionFeedback,
}) {
  const taskStatus = task.completed
    ? 'Completed'
    : task.startedAt
      ? 'In Progress'
      : 'Not Started'

  const statusClass = task.completed
    ? 'status-done'
    : task.startedAt
      ? 'status-in-progress'
      : 'status-not-started'

  const taskFeedback =
    completionFeedback?.occurrenceId === task.occurrenceId
      ? completionFeedback
      : null

  return (
    <div
      className={`task-item
        ${task.completed ? 'task-completed' : ''}
        ${task.priority === 'High' ? 'task-high-priority' : ''}`}
    >
      <label className="task-checkbox">
        <input
          type="checkbox"
          checked={task.completed}
          disabled={isUpdating}
          onChange={() => onToggle(task.occurrenceId)}
        />

        <span className="checkbox-visual" aria-hidden="true">
          <svg viewBox="0 0 20 20" className="checkbox-check">
            <path d="M4 10.5L8 14.5L16 6" />
          </svg>
        </span>
      </label>

      <div className="task-content">
        <h3 className={task.completed ? 'completed' : ''}>
          {task.title}
        </h3>
        <p>{task.description}</p>

        <div className="task-metadata-row" style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px' }}>
          <span className={`priority-badge priority-${task.priority.toLowerCase()}`}>
            {task.priority}
          </span>
          <span className={`task-status ${statusClass}`}>
            {taskStatus}
          </span>
          {task.isRecurring && (
            <span className="task-status status-pending">
              ↻ {task.frequency === 'weekly' ? 'Weekly' : 'Daily'}
            </span>
          )}
        </div>

        {taskFeedback && (
          <CompletionFeedback
            feedback={taskFeedback}
            onClose={onCloseCompletionFeedback}
          />
        )}
      </div>

      <div className="task-progress-control">
        {!task.completed && !task.startedAt && (
          <button
            type="button"
            className="start-task-button"
            onClick={() => onStart(task.occurrenceId)}
            disabled={isUpdating}
          >
            Start Task
          </button>
        )}
      </div>

      <TaskActionsMenu
        disabled={isUpdating}
        actions={[
          { label: 'Edit', onClick: () => onEdit(task) },
          { label: 'Pause', onClick: () => onPause(task.taskId) },
          { label: 'Archive', onClick: () => onArchive(task.taskId) },
          { label: 'Delete', onClick: () => onDelete(task.taskId), danger: true },
        ]}
      />
    </div>
  )
}


// SCHEDULED TASK ITEM

function ScheduledTaskItem({
  task,
  onEdit,
  onPause,
  onArchive,
  onDelete,
  isUpdating,
}) {
  return (
    <div className={`task-item scheduled-task-item ${task.priority === 'High' ? 'task-high-priority' : ''}`}>
      <div className="task-content">
        <h3>{task.title}</h3>
        <p>{task.description}</p>

        <div
          className="task-metadata-row"
          style={{
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
            flexWrap: 'wrap',
            marginTop: '10px',
          }}
        >
          <span className={`priority-badge priority-${task.priority.toLowerCase()}`}>
            {task.priority}
          </span>

          <span className="task-status status-pending">
            Scheduled
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '18px',
            flexWrap: 'wrap',
            marginTop: '12px',
            color: 'var(--color-muted)',
            fontSize: '13px',
          }}
        >
          <span>
            <strong>Scheduled for:</strong>{' '}
            {formatScheduledDate(task.reminderDate)}
          </span>

          {task.reminderTime && (
            <span>
              <strong>Reminder:</strong> {task.reminderTime}
            </span>
          )}
        </div>
      </div>

      <TaskActionsMenu
        disabled={isUpdating}
        actions={[
          { label: 'Edit', onClick: () => onEdit(task) },
          { label: 'Pause', onClick: () => onPause(task.taskId) },
          { label: 'Archive', onClick: () => onArchive(task.taskId) },
          { label: 'Delete', onClick: () => onDelete(task.taskId), danger: true },
        ]}
      />
    </div>
  )
}


// PAUSED TASK ITEM

function PausedTaskItem({
  task,
  onEdit,
  onResume,
  onArchive,
  onDelete,
  isUpdating,
}) {
  return (
    <div className="task-item paused-task-item">
      <div className="task-content">
        <h3>{task.title}</h3>
        <p>{task.description}</p>

        <div className="task-metadata-row" style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px' }}>
          <span className={`priority-badge priority-${task.priority.toLowerCase()}`}>
            {task.priority}
          </span>
          <span className="task-status status-pending">Paused</span>
          {task.isRecurring && (
            <span className="task-status status-pending">
              ↻ {task.frequency === 'weekly' ? 'Weekly' : 'Daily'}
            </span>
          )}
        </div>
      </div>

      <TaskActionsMenu
        disabled={isUpdating}
        actions={[
          { label: 'Edit', onClick: () => onEdit(task) },
          { label: 'Resume', onClick: () => onResume(task.taskId) },
          { label: 'Archive', onClick: () => onArchive(task.taskId) },
          { label: 'Delete', onClick: () => onDelete(task.taskId), danger: true },
        ]}
      />
    </div>
  )
}


// ARCHIVED TASK ITEM

function ArchivedTaskItem({
  task,
  onRestore,
  onDelete,
  isUpdating,
}) {
  return (
    <div className="task-item archived-task-item">
      <div className="task-content">
        <h3>{task.title}</h3>
        <p>{task.description}</p>

        <div className="task-metadata-row" style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '10px' }}>
          <span className={`priority-badge priority-${task.priority.toLowerCase()}`}>
            {task.priority}
          </span>
          <span className="task-status status-pending">Archived</span>
          {task.isRecurring && (
            <span className="task-status status-pending">
              ↻ {task.frequency === 'weekly' ? 'Weekly' : 'Daily'}
            </span>
          )}
        </div>

        {task.archivedAt && (
          <p className="archived-date" style={{ marginTop: '6px' }}>
            Archived on {formatArchiveDate(task.archivedAt)}
          </p>
        )}
      </div>

      <TaskActionsMenu
        disabled={isUpdating}
        actions={[
          { label: 'Restore', onClick: () => onRestore(task.taskId) },
          { label: 'Delete', onClick: () => onDelete(task.taskId), danger: true },
        ]}
      />
    </div>
  )
}


// GLOBAL SUCCESS TOAST

function SuccessToast({ message, onClose }) {
  return (
    <div className="success-toast" role="status" aria-live="polite">
      <span className="toast-icon" aria-hidden="true">✓</span>
      <span className="toast-message">{message}</span>

      <button
        type="button"
        className="toast-close"
        onClick={onClose}
      >
        ×
      </button>
    </div>
  )
}


// REAL-TIME WORKSPACE CLOCK

function WorkspaceClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(new Date())
    }, 1000)

    return () => window.clearInterval(intervalId)
  }, [])

  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const seconds = String(now.getSeconds()).padStart(2, '0')

  return (
    <div
      className="workspace-clock"
      aria-label={`Local time ${hours}:${minutes}:${seconds}`}
    >
      <span className="workspace-clock-label">
        <span className="clock-live-indicator" />
        LOCAL TIME
      </span>

      <time className="workspace-clock-time">
        <span>{hours}</span>
        <span className="clock-separator">:</span>
        <span>{minutes}</span>
        <span className="clock-separator">:</span>
        <span key={seconds} className="clock-seconds">
          {seconds}
        </span>
      </time>
    </div>
  )
}


// DASHBOARD LIVE DATE DISPLAY WIDGET

function DashboardDateWidget() {
  const [currentDate, setCurrentDate] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDate(new Date())
    }, 60000)

    return () => clearInterval(timer)
  }, [])

  const dayName = currentDate.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase()
  const monthName = currentDate.toLocaleDateString(undefined, { month: 'long' }).toUpperCase()
  const dayNum = currentDate.getDate()
  const yearNum = currentDate.getFullYear()

  const formattedString = `${dayName}, ${monthName} ${dayNum}, ${yearNum}`

  return (
    <div className="dashboard-date-widget" aria-label={`Current date ${formattedString}`}>
      <span className="date-widget-icon" aria-hidden="true">📅</span>
      <span className="date-widget-text">{formattedString}</span>
    </div>
  )
}


// CUSTOM CONFIRMATION MODAL

function ConfirmationModal({ confirmation, isBusy, onConfirm, onCancel }) {
  const cancelButtonRef = useRef(null)

  useEffect(() => {
    if (!confirmation) return
    cancelButtonRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isBusy) onCancel()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [confirmation, isBusy, onCancel])

  if (!confirmation) return null

  return (
    <div className="confirmation-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isBusy) onCancel()
    }}>
      <section className="confirmation-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirmation-title" aria-describedby="confirmation-message">
        <div className={`confirmation-icon ${confirmation.danger ? 'confirmation-icon-danger' : ''}`} aria-hidden="true">{confirmation.danger ? '!' : '↗'}</div>
        <h2 id="confirmation-title">{confirmation.title}</h2>
        <p id="confirmation-message">{confirmation.message}</p>
        <div className="confirmation-actions">
          <button ref={cancelButtonRef} type="button" className="confirmation-cancel" onClick={onCancel} disabled={isBusy}>Cancel</button>
          <button type="button" className={`confirmation-confirm ${confirmation.danger ? 'confirmation-confirm-danger' : ''}`} onClick={onConfirm} disabled={isBusy}>
            {isBusy ? 'Please wait...' : confirmation.confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}


// USE THE BROWSER'S LOCAL CALENDAR DATE
function getLocalDateString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}


// MAIN APP

function App() {
  const [token, setToken] = useState(
    () =>
      localStorage.getItem('dayflow_token') ||
      sessionStorage.getItem('dayflow_token')
  )

  // USER PROFILE / USERNAME SETUP
  const [username, setUsername] = useState('')
  const [usernameInput, setUsernameInput] = useState('')
  const [profileLoading, setProfileLoading] = useState(() =>
    Boolean(
      localStorage.getItem('dayflow_token') ||
      sessionStorage.getItem('dayflow_token')
    )
  )
  const [profileLoadError, setProfileLoadError] = useState('')
  const [usernameError, setUsernameError] = useState('')
  const [isSavingUsername, setIsSavingUsername] = useState(false)
  const [profileRetryCount, setProfileRetryCount] = useState(0)

  const [theme, setTheme] = useState(
    () => localStorage.getItem('dayflow_theme') || 'light'
  )

  // SETTINGS EXPANDABLE SECTIONS & NOTIFICATION PREFERENCES
  const [displaySectionOpen, setDisplaySectionOpen] = useState(false)
  const [notificationsSectionOpen, setNotificationsSectionOpen] = useState(false)
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(false)
  const [notificationEmail, setNotificationEmail] = useState('')
  const [pushRemindersEnabled, setPushRemindersEnabled] = useState(false)
  const [notificationSavedNote, setNotificationSavedNote] = useState('')

  const [tasks, setTasks] = useState([])
  const [taskDefinitions, setTaskDefinitions] = useState([])

  const [loadingTasks, setLoadingTasks] = useState(false)
  const [loadingTaskDefinitions, setLoadingTaskDefinitions] = useState(false)
  const [dashboardError, setDashboardError] = useState('')

  const [activeView, setActiveView] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  // PWA INSTALLATION STATE
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null)
  const [isAppInstalled, setIsAppInstalled] = useState(() => {
    if (typeof window === 'undefined') return false
    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches
    return Boolean(isStandalone || navigator.standalone === true)
  })
  const [installHelpOpen, setInstallHelpOpen] = useState(false)

  // QUICK FILTER STATE FOR TODAY'S TASKS
  const [taskFilter, setTaskFilter] = useState('all') // 'all' | 'pending' | 'high' | 'completed'

  // COMPLETED HISTORY STATE
  const [historyData, setHistoryData] = useState([])
  const [historyRange, setHistoryRange] = useState('today')
  const [historyStartDate, setHistoryStartDate] = useState('')
  const [historyEndDate, setHistoryEndDate] = useState('')
  const [loadingHistory, setLoadingHistory] = useState(false)

  // WEEKLY REVIEW STATE
  const [weeklyData, setWeeklyData] = useState(null)
  const [loadingWeekly, setLoadingWeekly] = useState(false)

  // STANDARD CREATE / EDIT TASK FORM

  const [showForm, setShowForm] = useState(false)
  const [editingTask, setEditingTask] = useState(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('Normal')
  const [reminderDate, setReminderDate] = useState('')
  const [reminderTime, setReminderTime] = useState('')

  // RECURRENCE OPTIONS WITHIN THE STANDARD TASK FORM

  const [isRecurring, setIsRecurring] = useState(false)
  const [frequency, setFrequency] = useState('daily')
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5])

  const [startsOn, setStartsOn] = useState(
    () => getLocalDateString()
  )

  const [endsOn, setEndsOn] = useState('')

  // TELEGRAM

  const [telegramLinkUrl, setTelegramLinkUrl] = useState('')
  const [isGeneratingTelegramLink, setIsGeneratingTelegramLink] = useState(false)
  const [isSendingTestTelegram, setIsSendingTestTelegram] = useState(false)
  const [isRollingOver, setIsRollingOver] = useState(false)

  // FEEDBACK AND LOADING

  const [toastMessage, setToastMessage] = useState('')
  const [completionFeedback, setCompletionFeedback] = useState(null)
  const [actionError, setActionError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const [isConfirmingAction, setIsConfirmingAction] = useState(false)

  const [updatingTaskIds, setUpdatingTaskIds] = useState([])
  const [isCreatingTask, setIsCreatingTask] = useState(false)
  const [isEditingTask, setIsEditingTask] = useState(false)

  const isSubmitting = useRef(false)

  const displayName = username
  const greeting = getGreeting()
  const dailyQuote = getDailyQuote()


  // PERSIST THEME PREFERENCE

  useEffect(() => {
    localStorage.setItem('dayflow_theme', theme)
  }, [theme])


  // CAPTURE THE BROWSER'S NATIVE PWA INSTALL PROMPT
  useEffect(() => {
    const displayModeQuery = window.matchMedia('(display-mode: standalone)')

    function syncInstalledState() {
      setIsAppInstalled(
        displayModeQuery.matches || navigator.standalone === true
      )
    }

    function handleBeforeInstallPrompt(event) {
      event.preventDefault()
      setDeferredInstallPrompt(event)
    }

    function handleAppInstalled() {
      setIsAppInstalled(true)
      setDeferredInstallPrompt(null)
      setInstallHelpOpen(false)
    }

    displayModeQuery.addEventListener?.('change', syncInstalledState)
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      displayModeQuery.removeEventListener?.('change', syncInstalledState)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])


  async function handleInstallClick() {
    if (!deferredInstallPrompt) {
      setInstallHelpOpen((open) => !open)
      return
    }

    const installPrompt = deferredInstallPrompt
    setInstallHelpOpen(false)

    try {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice

      if (choice?.outcome === 'accepted') {
        setDeferredInstallPrompt(null)
      } else {
        setDeferredInstallPrompt(null)
      }
    } catch (error) {
      setDeferredInstallPrompt(null)
      setInstallHelpOpen(true)
    }
  }


  // SIDEBAR DRAWER BEHAVIOUR

  useEffect(() => {
    if (!sidebarOpen) return

    function handleEscape(event) {
      if (event.key === 'Escape') setSidebarOpen(false)
    }

    document.addEventListener('keydown', handleEscape)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = ''
    }
  }, [sidebarOpen])


  // AUTHENTICATION

  function handleLogin(data, rememberMe = false) {
    const storage = rememberMe ? localStorage : sessionStorage
    const otherStorage = rememberMe ? sessionStorage : localStorage

    storage.setItem('dayflow_token', data.access_token)
    storage.setItem('dayflow_email', data.email || '')

    // Keep only one active copy of the authentication data.
    otherStorage.removeItem('dayflow_token')
    otherStorage.removeItem('dayflow_email')

    setUsername('')
    setUsernameInput('')
    setProfileLoadError('')
    setUsernameError('')
    setProfileLoading(true)
    setToken(data.access_token)
  }


  function handleLogout() {
    localStorage.removeItem('dayflow_token')
    localStorage.removeItem('dayflow_email')
    sessionStorage.removeItem('dayflow_token')
    sessionStorage.removeItem('dayflow_email')

    setToken(null)
    setUsername('')
    setUsernameInput('')
    setProfileLoading(false)
    setProfileLoadError('')
    setUsernameError('')
    setTasks([])
    setTaskDefinitions([])
    setDashboardError('')
    setActionError('')
    setToastMessage('')
    setCompletionFeedback(null)
    setConfirmation(null)
    setIsConfirmingAction(false)
    setUpdatingTaskIds([])
    setEditingTask(null)
    setShowForm(false)
    setTelegramLinkUrl('')
    setActiveView('dashboard')
    setSidebarOpen(false)
  }


  // LOAD THE AUTHENTICATED USER PROFILE BEFORE SHOWING THE DASHBOARD
  useEffect(() => {
    if (!token) {
      setProfileLoading(false)
      setUsername('')
      setUsernameInput('')
      setProfileLoadError('')
      return
    }

    let active = true
    setProfileLoading(true)
    setProfileLoadError('')

    async function loadProfile() {
      try {
        const profile = await getCurrentUser(token)
        if (!active) return

        const savedUsername = String(
          profile?.username || profile?.profile?.username || ''
        ).trim().toLowerCase()

        setUsername(savedUsername)
        setUsernameInput(savedUsername)
      } catch (error) {
        if (active) {
          setProfileLoadError(
            error.message || 'Unable to load your account profile.'
          )
        }
      } finally {
        if (active) setProfileLoading(false)
      }
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [token, profileRetryCount])


  async function handleUsernameSubmit(event) {
    event.preventDefault()
    setUsernameError('')

    const cleanUsername = usernameInput.trim().toLowerCase()

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUsername)) {
      setUsernameError(
        'Username must be 3–24 characters and contain only letters, numbers, or underscores.'
      )
      return
    }

    try {
      setIsSavingUsername(true)
      const result = await updateUsername(token, cleanUsername)
      const savedUsername = String(result?.username || cleanUsername)
        .trim()
        .toLowerCase()

      setUsername(savedUsername)
      setUsernameInput(savedUsername)
      setUsernameError('')
    } catch (error) {
      setUsernameError(
        error.message || 'Unable to save your username. Please try again.'
      )
    } finally {
      setIsSavingUsername(false)
    }
  }


  // TASK DATA

  async function refreshTaskData() {
    const [todayData, allTasksData] = await Promise.all([
      getTodayTasks(token),
      getMyTasks(token),
    ])

    setTasks(formatTasks(todayData.tasks))
    setTaskDefinitions(formatTaskDefinitions(allTasksData.tasks))
  }


  useEffect(() => {
    if (!token || !username) return

    let active = true

    async function loadTasks() {
      try {
        setLoadingTasks(true)
        setLoadingTaskDefinitions(true)
        setDashboardError('')

        const [todayData, allTasksData] = await Promise.all([
          getTodayTasks(token),
          getMyTasks(token),
        ])

        if (!active) return

        setTasks(formatTasks(todayData.tasks))
        setTaskDefinitions(formatTaskDefinitions(allTasksData.tasks))

      } catch (error) {
        if (active) {
          setDashboardError(
            error.message || 'Unable to retrieve your tasks.'
          )
        }

      } finally {
        if (active) {
          setLoadingTasks(false)
          setLoadingTaskDefinitions(false)
        }
      }
    }

    loadTasks()

    return () => {
      active = false
    }
  }, [token, username])


  // LOAD COMPLETED HISTORY DATA
  useEffect(() => {
    if (!token || activeView !== 'history') return

    let active = true

    async function loadHistory() {
      try {
        setLoadingHistory(true)
        setActionError('')
        const data = await getCompletedHistory(token, historyRange, historyStartDate, historyEndDate)
        if (!active) return
        setHistoryData(data.history || [])
      } catch (error) {
        if (active) {
          setActionError(error.message || 'Unable to load completed task history.')
        }
      } finally {
        if (active) {
          setLoadingHistory(false)
        }
      }
    }

    loadHistory()

    return () => {
      active = false
    }
  }, [token, activeView, historyRange, historyStartDate, historyEndDate])


  // LOAD WEEKLY REVIEW DATA
  useEffect(() => {
    if (!token || activeView !== 'weekly') return

    let active = true

    async function loadWeekly() {
      try {
        setLoadingWeekly(true)
        setActionError('')
        const data = await getWeeklyReview(token)
        if (!active) return
        setWeeklyData(data)
      } catch (error) {
        if (active) {
          setActionError(error.message || 'Unable to load weekly review.')
        }
      } finally {
        if (active) {
          setLoadingWeekly(false)
        }
      }
    }

    loadWeekly()

    return () => {
      active = false
    }
  }, [token, activeView])


  // GLOBAL TOAST AUTO-DISMISS

  useEffect(() => {
    if (!toastMessage) return

    const timer = window.setTimeout(
      () => setToastMessage(''),
      3500
    )

    return () => window.clearTimeout(timer)
  }, [toastMessage])


  // TASK COMPLETION FEEDBACK AUTO-DISMISS

  useEffect(() => {
    if (!completionFeedback) return

    const timer = window.setTimeout(
      () => setCompletionFeedback(null),
      4500
    )

    return () => window.clearTimeout(timer)
  }, [completionFeedback])


  // SUMMARY DATA

  const completedTasks = tasks.filter(
    (task) => task.completed
  ).length

  const pendingTasks = tasks.length - completedTasks

  const completionRate = tasks.length === 0
    ? 0
    : Math.round((completedTasks / tasks.length) * 100)

  const pausedTasks = taskDefinitions.filter(
    (task) => !task.isActive && !task.archivedAt
  )

  const archivedTasks = taskDefinitions.filter(
    (task) => Boolean(task.archivedAt)
  )

  // FILTERED TASKS FOR TODAY
  const filteredTasks = tasks.filter((task) => {
    if (taskFilter === 'high') return task.priority === 'High'
    if (taskFilter === 'pending') return !task.completed
    if (taskFilter === 'completed') return task.completed
    return true
  })

  // SCHEDULED TASKS
  // Active tasks with a reminder date later than today.

  const todayDate = getLocalDateString()

  const scheduledTasks = taskDefinitions
    .filter((task) =>
      task.isActive &&
      !task.archivedAt &&
      task.reminderDate &&
      task.reminderDate > todayDate
    )
    .sort((a, b) =>
      a.reminderDate.localeCompare(b.reminderDate)
    )


  // FORM RESET

  function resetTaskForm() {
    setTitle('')
    setDescription('')
    setPriority('Normal')
    setReminderDate('')
    setReminderTime('')
    setIsRecurring(false)
    setFrequency('daily')
    setWeekdays([1, 2, 3, 4, 5])
    setStartsOn(getLocalDateString())
    setEndsOn('')
    setEditingTask(null)
    setShowForm(false)
    setActionError('')
  }


  // OPEN CREATE FORM

  function handleOpenCreateForm() {
    if (isSubmitting.current) return

    setEditingTask(null)
    setTitle('')
    setDescription('')
    setPriority('Normal')
    setReminderDate('')
    setReminderTime('')
    setIsRecurring(false)
    setFrequency('daily')
    setWeekdays([1, 2, 3, 4, 5])
    setStartsOn(getLocalDateString())
    setEndsOn('')
    setActionError('')
    setShowForm(true)
  }


  // EDIT TASK

  function handleEditTask(task) {
    if (isSubmitting.current) return

    setActiveView('dashboard')

    setEditingTask(task)
    setTitle(task.title)
    setDescription(
      task.description === 'No description added.'
        ? ''
        : task.description
    )
    setPriority(task.priority)
    setReminderDate(task.reminderDate || '')
    setReminderTime(task.reminderTime || '')

    setIsRecurring(Boolean(task.isRecurring))
    setFrequency(task.frequency || 'daily')
    setWeekdays(
      Array.isArray(task.weekdays) && task.weekdays.length > 0
        ? task.weekdays
        : [1, 2, 3, 4, 5]
    )
    setStartsOn(task.startsOn || getLocalDateString())
    setEndsOn(task.endsOn || '')

    setActionError('')
    setToastMessage('')
    setCompletionFeedback(null)
    setShowForm(true)

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }


  // START TASK

  async function handleStartTask(occurrenceId) {
    if (updatingTaskIds.includes(occurrenceId)) return

    const selectedTask = tasks.find(
      (task) => task.occurrenceId === occurrenceId
    )

    if (!selectedTask || selectedTask.completed || selectedTask.startedAt) return

    setUpdatingTaskIds((ids) => [...ids, occurrenceId])
    setActionError('')
    setToastMessage('')

    try {
      const response = await startOccurrence(token, occurrenceId)
      const startedAt = response?.occurrence?.started_at || new Date().toISOString()

      setTasks((currentTasks) => currentTasks.map((task) =>
        task.occurrenceId === occurrenceId
          ? { ...task, startedAt }
          : task
      ))

      setToastMessage('Task started. Keep your focus on the next step.')

    } catch (error) {
      setActionError(error.message || 'Unable to start this task.')

    } finally {
      setUpdatingTaskIds((ids) =>
        ids.filter((id) => id !== occurrenceId)
      )
    }
  }


  // COMPLETE / UNDO TASK

  async function handleToggle(occurrenceId) {
    if (updatingTaskIds.includes(occurrenceId)) return

    const selectedTask = tasks.find(
      (task) => task.occurrenceId === occurrenceId
    )

    if (!selectedTask) return

    const previousStatus = selectedTask.completed
    const newStatus = !previousStatus

    setUpdatingTaskIds((currentIds) => [
      ...currentIds,
      occurrenceId,
    ])

    setActionError('')
    setToastMessage('')
    setCompletionFeedback(null)

    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.occurrenceId === occurrenceId
          ? {
              ...task,
              completed: newStatus,
              ...(newStatus && !task.startedAt
                ? { startedAt: new Date().toISOString() }
                : {}),
            }
          : task
      )
    )

    try {
      const response = previousStatus
        ? await undoOccurrence(token, occurrenceId)
        : await completeOccurrence(token, occurrenceId)

      const confirmedStatus =
        response?.occurrence?.is_completed ?? newStatus

      const confirmedStartedAt =
        response?.occurrence?.started_at ||
        selectedTask.startedAt ||
        (confirmedStatus ? new Date().toISOString() : null)

      setTasks((currentTasks) =>
        currentTasks.map((task) =>
          task.occurrenceId === occurrenceId
            ? {
                ...task,
                completed: confirmedStatus,
                startedAt: confirmedStartedAt,
              }
            : task
        )
      )

      if (confirmedStatus) {
        playSuccessChime()
      }

      // SHOW ROTATING VARIETY OF FEEDBACK MESSAGES AFTER SERVER CONFIRMATION

      setCompletionFeedback({
        occurrenceId,
        type: confirmedStatus ? 'success' : 'neutral',
        message: confirmedStatus
          ? getRandomSuccessMessage()
          : 'Task marked as incomplete.',
      })

    } catch (error) {
      setTasks((currentTasks) =>
        currentTasks.map((task) =>
          task.occurrenceId === occurrenceId
            ? {
                ...task,
                completed: previousStatus,
                startedAt: selectedTask.startedAt,
              }
            : task
        )
      )

      setActionError(
        error.message || 'Unable to update this task.'
      )

    } finally {
      setUpdatingTaskIds((currentIds) =>
        currentIds.filter((id) => id !== occurrenceId)
      )
    }
  }


  // VALIDATE TASK REMINDER

  function validateTaskReminder() {
    if (isRecurring) {
      if (!startsOn) {
        setActionError('Select a start date for the recurring task.')
        return false
      }

      if (startsOn < getLocalDateString() && !editingTask) {
        setActionError('The recurrence start date cannot be in the past.')
        return false
      }

      if (endsOn && endsOn < startsOn) {
        setActionError(
          'The end date cannot be earlier than the start date.'
        )
        return false
      }

      if (frequency === 'weekly' && weekdays.length === 0) {
        setActionError(
          'Select at least one weekday for a weekly task.'
        )
        return false
      }

      return true
    }

    if (Boolean(reminderDate) !== Boolean(reminderTime)) {
      setActionError(
        'Select both a Reminder Date and Reminder Time, or leave both empty.'
      )
      return false
    }

    if (reminderDate && reminderDate < getLocalDateString()) {
      setActionError('Reminder Date cannot be in the past.')
      return false
    }

    return true
  }


  // CREATE TASK

  async function handleAddTask() {
    const trimmedTitle = title.trim()

    if (!trimmedTitle) {
      setActionError('Task title cannot be empty.')
      return
    }

    if (!validateTaskReminder()) return

    try {
      if (isRecurring) {
        await createRecurringTask(token, {
          title: trimmedTitle,
          description: description.trim() || null,
          priority: priority.toLowerCase(),
          frequency,
          weekdays: frequency === 'weekly'
            ? weekdays
            : null,
          starts_on: startsOn,
          ends_on: endsOn || null,
          reminder_time: reminderTime
            ? `${reminderTime}:00`
            : null,
        })

        resetTaskForm()
        setToastMessage('Recurring task created successfully.')

      } else {
        await createTask(token, {
          title: trimmedTitle,
          description: description.trim() || null,
          priority: priority.toLowerCase(),
          reminder_date: reminderDate || null,
          reminder_time: reminderTime
            ? `${reminderTime}:00`
            : null,
        })

        resetTaskForm()
        setToastMessage('Task created successfully.')
      }

      try {
        await refreshTaskData()
      } catch (refreshError) {
        setActionError(
          'Task created successfully, but the task lists could not be refreshed. Reload the page.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || 'Unable to create your task.'
      )
    }
  }


  // UPDATE TASK AND ITS RECURRENCE SETTINGS

  async function handleUpdateTask() {
    if (!editingTask) return

    const trimmedTitle = title.trim()

    if (!trimmedTitle) {
      setActionError('Task title cannot be empty.')
      return
    }

    if (!validateTaskReminder()) return

    try {
      await updateTaskRecurrence(token, editingTask.taskId, {
        title: trimmedTitle,
        description: description.trim() || null,
        priority: priority.toLowerCase(),

        is_recurring: isRecurring,

        frequency: isRecurring
          ? frequency
          : null,

        weekdays: isRecurring && frequency === 'weekly'
          ? weekdays
          : null,

        starts_on: isRecurring
          ? startsOn
          : null,

        ends_on: isRecurring
          ? endsOn || null
          : null,

        reminder_time: reminderTime
          ? `${reminderTime}:00`
          : null,

        reminder_date: isRecurring
          ? null
          : reminderDate || null,
      })

      resetTaskForm()
      setToastMessage('Task updated successfully.')

      try {
        await refreshTaskData()
      } catch (refreshError) {
        setActionError(
          'Task updated successfully, but the task lists could not be refreshed. Reload the page.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || 'Unable to update your task.'
      )
    }
  }


  async function handleSubmitTask(event) {
    event.preventDefault()

    if (isSubmitting.current) return

    isSubmitting.current = true

    setActionError('')
    setToastMessage('')

    if (editingTask) {
      setIsEditingTask(true)
    } else {
      setIsCreatingTask(true)
    }

    try {
      if (editingTask) {
        await handleUpdateTask()
      } else {
        await handleAddTask()
      }

    } finally {
      isSubmitting.current = false
      setIsCreatingTask(false)
      setIsEditingTask(false)
    }
  }


  // MANUAL ROLLOVER

  async function handleManualRollover() {
    if (isRollingOver) return

    setIsRollingOver(true)
    setActionError('')
    setToastMessage('')

    try {
      await rolloverTasks(token)
      setToastMessage('Incomplete tasks rolled over successfully.')

      try {
        await refreshTaskData()
      } catch (refreshError) {
        setActionError(
          'Tasks were rolled over, but the lists could not be refreshed. Reload the page.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || 'Unable to rollover tasks.'
      )

    } finally {
      setIsRollingOver(false)
    }
  }


  // PAUSE / RESUME

  async function handlePauseResume(taskId, action) {
    if (updatingTaskIds.includes(taskId)) return

    setUpdatingTaskIds((currentIds) => [
      ...currentIds,
      taskId,
    ])

    setActionError('')
    setToastMessage('')

    try {
      if (action === 'pause') {
        await pauseTask(token, taskId)
      } else {
        await resumeTask(token, taskId)
      }

      setToastMessage(
        action === 'pause'
          ? 'Task paused successfully.'
          : 'Task resumed successfully.'
      )

      try {
        await refreshTaskData()
      } catch (refreshError) {
        setActionError(
          'The task status was updated, but the lists could not be refreshed. Reload the page.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || `Unable to ${action} this task.`
      )

    } finally {
      setUpdatingTaskIds((currentIds) =>
        currentIds.filter((id) => id !== taskId)
      )
    }
  }


  // CUSTOM ARCHIVE CONFIRMATION

  function requestArchiveTask(taskId) {
    setConfirmation({
      title: 'Archive this task?',
      message: 'This task will be moved out of your active workspace. You can restore it later from Archived Tasks.',
      confirmLabel: 'Archive task',
      danger: false,
      onConfirm: () => handleArchiveTask(taskId),
    })
  }


  // ARCHIVE TASK

  async function handleArchiveTask(taskId) {
    if (updatingTaskIds.includes(taskId)) return

    setUpdatingTaskIds((currentIds) => [
      ...currentIds,
      taskId,
    ])

    setActionError('')
    setToastMessage('')

    try {
      await archiveTask(token, taskId)
      setToastMessage('Task archived successfully.')

      try {
        await refreshTaskData()
      } catch (refreshError) {
        setActionError(
          'Task archived successfully, but the lists could not be refreshed. Reload the page.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || 'Unable to archive this task.'
      )

    } finally {
      setUpdatingTaskIds((currentIds) =>
        currentIds.filter((id) => id !== taskId)
      )
    }
  }


  // RESTORE ARCHIVED TASK

  async function handleUnarchiveTask(taskId) {
    if (updatingTaskIds.includes(taskId)) return

    setUpdatingTaskIds((currentIds) => [
      ...currentIds,
      taskId,
    ])

    setActionError('')
    setToastMessage('')

    try {
      const response = await unarchiveTask(token, taskId)

      const restoredAsActive =
        response?.task?.is_active ?? true

      setToastMessage(
        restoredAsActive
          ? 'Task restored to Active Tasks.'
          : 'Task restored to Paused Tasks.'
      )

      try {
        await refreshTaskData()
      } catch (refreshError) {
        setActionError(
          'Task restored successfully, but the lists could not be refreshed. Reload the page.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || 'Unable to restore this task.'
      )

    } finally {
      setUpdatingTaskIds((currentIds) =>
        currentIds.filter((id) => id !== taskId)
      )
    }
  }


  // CUSTOM DELETE CONFIRMATION

  function requestDeleteTask(taskId) {
    setConfirmation({
      title: 'Permanently delete this task?',
      message: 'This action cannot be undone. The task and its associated occurrences will be permanently removed.',
      confirmLabel: 'Delete permanently',
      danger: true,
      onConfirm: () => handleDeleteTask(taskId),
    })
  }


  // DELETE TASK

  async function handleDeleteTask(taskId) {
    if (!taskId) {
      setActionError('Invalid task ID for deletion.')
      return
    }

    if (updatingTaskIds.includes(taskId)) return

    setUpdatingTaskIds((currentIds) => [
      ...currentIds,
      taskId,
    ])

    setActionError('')
    setToastMessage('')

    try {
      await deleteTask(token, taskId)
      setToastMessage('Task permanently deleted.')

      try {
        await refreshTaskData()
      } catch (refreshError) {
        setActionError(
          'Task deleted successfully, but the lists could not be refreshed. Reload the page.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || 'Unable to delete this task.'
      )

    } finally {
      setUpdatingTaskIds((currentIds) =>
        currentIds.filter((id) => id !== taskId)
      )
    }
  }


  // CONFIRMATION MODAL ACTIONS

  const handleCancelConfirmation = () => {
    if (!isConfirmingAction) setConfirmation(null)
  }

  async function handleConfirmAction() {
    if (!confirmation || isConfirmingAction) return

    setIsConfirmingAction(true)

    try {
      await confirmation.onConfirm()
      setConfirmation(null)
    } finally {
      setIsConfirmingAction(false)
    }
  }


  // TELEGRAM

  async function handleGenerateTelegramLink() {
    setIsGeneratingTelegramLink(true)
    setActionError('')
    setToastMessage('')

    try {
      const data = await createTelegramLink(token)

      if (data?.telegram_link) {
        setTelegramLinkUrl(data.telegram_link)
        setToastMessage('Telegram link generated successfully.')
      } else {
        setActionError(
          'The server did not return a Telegram linking URL.'
        )
      }

    } catch (error) {
      setActionError(
        error.message || 'Unable to generate Telegram link.'
      )

    } finally {
      setIsGeneratingTelegramLink(false)
    }
  }


  async function handleTestTelegram() {
    setIsSendingTestTelegram(true)
    setActionError('')
    setToastMessage('')

    try {
      await testTelegramMessage(token)
      setToastMessage(
        'Test message sent to Telegram successfully!'
      )

    } catch (error) {
      setActionError(
        error.message || 'Unable to send test message.'
      )

    } finally {
      setIsSendingTestTelegram(false)
    }
  }


  const isSavingTask = isCreatingTask || isEditingTask
  const installInstructions = getInstallInstructions()


  if (!token) {
    return <Login onLogin={handleLogin} />
  }

  if (profileLoading) {
    return (
      <main className="login-page profile-loading-page">
        <section
          className="login-card profile-loading-card"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="profile-loading-glow" aria-hidden="true" />

          <div className="login-brand profile-loading-brand">
            <div className="profile-orbit-wrap">
              <span className="profile-orbit-ring" aria-hidden="true" />
              <div className="login-logo profile-loading-logo">D</div>
            </div>
            <h1>Daily Flow</h1>
            <p className="profile-loading-tagline">Your day. Your priorities. Your flow.</p>
          </div>

          <div className="login-heading profile-loading-heading">
            <div className="profile-loading-title-row">
              <h2>Loading your profile</h2>
              <span className="profile-loading-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </div>
            <p>Please wait while we prepare your workspace.</p>
          </div>

          <div className="profile-loading-progress" aria-hidden="true">
            <div className="profile-loading-progress-bar" />
          </div>

          <div className="profile-loading-steps" aria-hidden="true">
            <span className="profile-step-pill is-active">Session</span>
            <span className="profile-step-pill is-pulsing">Profile</span>
            <span className="profile-step-pill">Workspace</span>
          </div>
        </section>
      </main>
    )
  }

  if (profileLoadError) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="login-brand">
            <div className="login-logo">D</div>
            <h1>Daily Flow</h1>
          </div>
          <div className="login-heading">
            <h2>Unable to load your profile</h2>
            <p>{profileLoadError}</p>
          </div>
          <button
            type="button"
            className="login-submit"
            onClick={() => setProfileRetryCount((count) => count + 1)}
          >
            Try again
          </button>
          <div className="login-footer-toggle" style={{ marginTop: '18px' }}>
            <button type="button" className="footer-toggle-btn" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </section>
      </main>
    )
  }

  if (!username) {
    return (
      <main className="login-page">
        <section className="login-card">
          <div className="login-brand">
            <div className="login-logo">D</div>
            <h1>Daily Flow</h1>
            <p>Your day. Your priorities. Your flow.</p>
          </div>

          <div className="login-heading">
            <h2>Choose your username</h2>
            <p>This will be used to identify you in your DailyFlow workspace.</p>
          </div>

          <form onSubmit={handleUsernameSubmit}>
            <div className="login-field">
              <label htmlFor="profile-username">Username</label>
              <input
                id="profile-username"
                type="text"
                value={usernameInput}
                onChange={(event) => {
                  setUsernameInput(event.target.value)
                  setUsernameError('')
                }}
                placeholder="Choose a username"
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

            {usernameError && (
              <p className="login-error" role="alert">
                {usernameError}
              </p>
            )}

            <button
              type="submit"
              className="login-submit"
              disabled={isSavingUsername}
            >
              {isSavingUsername ? 'Saving username...' : 'Save username'}
            </button>
          </form>

          <div className="login-footer-toggle" style={{ marginTop: '18px' }}>
            <button type="button" className="footer-toggle-btn" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </section>
      </main>
    )
  }

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <div className={`app-layout theme-${theme} ${sidebarOpen ? 'navigation-drawer-open' : ''}`} id="dashboard">
        {sidebarOpen && (
          <button
            type="button"
            className="sidebar-backdrop"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <Sidebar
          activeView={activeView}
          onLogout={handleLogout}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onViewChange={(view) => {
            setActiveView(view)
            setActionError('')
            setSidebarOpen(false)
          }}
          scheduledCount={scheduledTasks.length}
          pausedCount={pausedTasks.length}
          archivedCount={archivedTasks.length}
          isAppInstalled={isAppInstalled}
          canInstall={Boolean(deferredInstallPrompt)}
          installHelpOpen={installHelpOpen}
          installInstructions={installInstructions}
          onInstallClick={handleInstallClick}
          onToggleInstallHelp={() => setInstallHelpOpen((open) => !open)}
        />

        <main className="main-content">

          {toastMessage && (
            <SuccessToast
              message={toastMessage}
              onClose={() => setToastMessage('')}
            />
          )}

          {/* GLOBAL ACTION ERROR */}

          {actionError && (
            <p
              className="task-action-error"
              role="alert"
              style={{
                color: 'var(--color-danger, #b42318)',
                marginBottom: '15px',
              }}
            >
              {actionError}
            </p>
          )}


          <header className="topbar">
            <div className="topbar-left">
              <button
                type="button"
                className="sidebar-toggle"
                aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={sidebarOpen}
                aria-controls="app-sidebar"
                onClick={() => setSidebarOpen((open) => !open)}
              >
                <span />
                <span />
                <span />
              </button>

              <div>
                <span className="breadcrumb">Workspace / </span>
                <strong>
                  {activeView === 'scheduled'
                    ? 'Scheduled Tasks'
                    : activeView === 'paused'
                      ? 'Paused Tasks'
                      : activeView === 'archived'
                        ? 'Archived Tasks'
                        : activeView === 'history'
                          ? 'Task History'
                          : activeView === 'weekly'
                            ? 'Weekly Review'
                            : activeView.charAt(0).toUpperCase() + activeView.slice(1)}
                </strong>
              </div>
            </div>

            <div className="topbar-right">
              <WorkspaceClock />
              <span className="workspace-status">
                ● Your workspace
              </span>

              <div className="topbar-avatar">LM</div>
            </div>
          </header>


          {/* ================= DASHBOARD ================= */}

          {activeView === 'dashboard' && (
            <>
              {!showForm && (
                <section className="welcome-section">
                <div className="welcome-content">
                  <span className="welcome-eyebrow">
                    YOUR DAILY OVERVIEW
                  </span>

                  <h1>
                    {greeting}, {displayName}.
                  </h1>

                  <DashboardDateWidget />

                  <p className="motivational-quote" style={{ marginTop: '10px' }}>
                    {dailyQuote}
                  </p>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    className="add-task-button"
                    onClick={handleOpenCreateForm}
                  >
                    <span>＋</span> Add New Task
                  </button>
                </div>
                </section>
              )}


              {/* CREATE / EDIT FORM */}

              {showForm && (
                <section className="task-form-section">
                  <div className="section-heading">
                    <div>
                      <h2>
                        {editingTask ? 'Edit task' : 'Create a task'}
                      </h2>

                      <p>
                        {editingTask
                          ? 'Update your task details below.'
                          : 'Add something you want to accomplish.'}
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSubmitTask}
                    className="task-form"
                  >
                    <label>
                      Task title

                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="What needs to get done?"
                        required
                        disabled={isSavingTask}
                      />
                    </label>

                    <label>
                      Description

                      <input
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Add a little more detail..."
                        disabled={isSavingTask}
                      />
                    </label>

                    <label>
                      Priority

                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value)}
                        disabled={isSavingTask}
                      >
                        <option>Normal</option>
                        <option>High</option>
                      </select>
                    </label>


                    {/* RECURRENCE TOGGLE */}

                    <div
                      style={{
                        padding: '16px',
                        border: '1px solid var(--color-border)',
                        borderRadius: '10px',
                        background: 'var(--color-background)',
                        marginTop: '5px',
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          cursor: isSavingTask ? 'not-allowed' : 'pointer',
                          fontWeight: '600',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isRecurring}
                          onChange={(e) => {
                            setIsRecurring(e.target.checked)
                            setActionError('')
                          }}
                          disabled={isSavingTask}
                          style={{
                            width: '17px',
                            height: '17px',
                            accentColor: 'var(--color-primary)',
                          }}
                        />

                        Repeat this task
                      </label>

                      <p
                        style={{
                          color: 'var(--color-muted)',
                          fontSize: '12px',
                          margin: '7px 0 0 27px',
                        }}
                      >
                        Enable this option only if you want this task to repeat automatically.
                      </p>
                    </div>


                    {/* RECURRENCE SETTINGS */}

                    {isRecurring && (
                      <div
                        style={{
                          display: 'grid',
                          gap: '15px',
                          padding: '16px',
                          border: '1px solid var(--color-border)',
                          borderRadius: '10px',
                        }}
                      >
                        <label>
                          Frequency

                          <select
                            value={frequency}
                            onChange={(e) => setFrequency(e.target.value)}
                            disabled={isSavingTask}
                          >
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                          </select>
                        </label>


                        {/* WEEKDAY SELECTION */}

                        {frequency === 'weekly' && (
                          <div style={{ marginBottom: '5px' }}>
                            <label
                              style={{
                                display: 'block',
                                marginBottom: '8px',
                                fontSize: '13px',
                                fontWeight: '500',
                              }}
                            >
                              Repeat on these weekdays
                            </label>

                            <div
                              style={{
                                display: 'flex',
                                gap: '8px',
                                flexWrap: 'wrap',
                              }}
                            >
                              {[
                                { label: 'Mon', val: 1 },
                                { label: 'Tue', val: 2 },
                                { label: 'Wed', val: 3 },
                                { label: 'Thu', val: 4 },
                                { label: 'Fri', val: 5 },
                                { label: 'Sat', val: 6 },
                                { label: 'Sun', val: 7 },
                              ].map((day) => {
                                const isSelected = weekdays.includes(day.val)

                                return (
                                  <button
                                    key={day.val}
                                    type="button"
                                    disabled={isSavingTask}
                                    onClick={() => {
                                      setWeekdays((currentDays) =>
                                        currentDays.includes(day.val)
                                          ? currentDays.filter(
                                              (value) => value !== day.val
                                            )
                                          : [...currentDays, day.val].sort(
                                              (a, b) => a - b
                                            )
                                      )
                                    }}
                                    style={{
                                      padding: '6px 12px',
                                      borderRadius: '6px',
                                      border: '1px solid var(--color-border)',
                                      background: isSelected
                                        ? 'var(--color-primary)'
                                        : 'var(--color-surface)',
                                      color: isSelected ? '#fff' : 'var(--color-text)',
                                      fontSize: '12px',
                                      cursor: isSavingTask ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    {day.label}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )}


                        {/* RECURRENCE DATE RANGE */}

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            gap: '15px',
                          }}
                        >
                          <label>
                            Starts on

                            <input
                              type="date"
                              value={startsOn}
                              min={editingTask ? undefined : getLocalDateString()}
                              onChange={(e) => setStartsOn(e.target.value)}
                              required
                              disabled={isSavingTask}
                            />
                          </label>

                          <label>
                            Ends on (Optional)

                            <input
                              type="date"
                              value={endsOn}
                              min={startsOn || undefined}
                              onChange={(e) => setEndsOn(e.target.value)}
                              disabled={isSavingTask}
                            />
                          </label>
                        </div>

                        <p
                          style={{
                            color: 'var(--color-muted)',
                            fontSize: '12px',
                            margin: 0,
                          }}
                        >
                          Daily tasks repeat every day. Weekly tasks repeat only on the weekdays selected above.
                        </p>
                      </div>
                    )}


                    {/* REMINDER DATE AND TIME */}

                    {!isRecurring && (
                      <>
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            gap: '15px',
                          }}
                        >
                          <label>
                            Reminder Date (Optional)

                            <input
                              type="date"
                              value={reminderDate}
                              min={getLocalDateString()}
                              onChange={(e) => setReminderDate(e.target.value)}
                              disabled={isSavingTask}
                            />
                          </label>

                          <label>
                            Reminder Time (Optional)

                            <input
                              type="time"
                              value={reminderTime}
                              onChange={(e) => setReminderTime(e.target.value)}
                              disabled={isSavingTask}
                            />
                          </label>
                        </div>

                        <p
                          style={{
                            color: 'var(--color-muted)',
                            fontSize: '12px',
                            marginTop: '-8px',
                          }}
                        >
                          Select both a date and time to schedule a reminder. A future date schedules the task to appear on that date.
                        </p>
                      </>
                    )}


                    {/* RECURRING REMINDER TIME */}

                    {isRecurring && (
                      <label>
                        Reminder Time (Optional)

                        <input
                          type="time"
                          value={reminderTime}
                          onChange={(e) => setReminderTime(e.target.value)}
                          disabled={isSavingTask}
                        />

                        <span
                          style={{
                            display: 'block',
                            color: 'var(--color-muted)',
                            fontSize: '12px',
                            marginTop: '5px',
                          }}
                        >
                          This reminder time applies to each scheduled occurrence.
                        </span>
                      </label>
                    )}


                    <div
                      className="form-actions"
                      style={{ marginTop: '20px' }}
                    >
                      <button
                        type="button"
                        className="cancel-button"
                        onClick={resetTaskForm}
                        disabled={isSavingTask}
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        className="add-task-button"
                        disabled={isSavingTask}
                      >
                        {isCreatingTask
                          ? 'Creating...'
                          : isEditingTask
                            ? 'Saving changes...'
                            : editingTask
                              ? 'Save Changes'
                              : isRecurring
                                ? 'Create Recurring Task'
                                : 'Create Task'}
                      </button>
                    </div>
                  </form>
                </section>
              )}


              {!showForm && (
                <>
                  {/* SUMMARY CARDS */}

              <section className="summary-grid">
                <SummaryCard
                  label="Total tasks"
                  value={tasks.length}
                  detail="Tasks in your daily list"
                  accent="summary-total"
                />

                <SummaryCard
                  label="Completed"
                  value={completedTasks}
                  detail={`${completionRate}% completion rate`}
                  accent="summary-completed"
                />

                <SummaryCard
                  label="Pending"
                  value={pendingTasks}
                  detail="Still to be completed"
                  accent="summary-pending"
                />
              </section>


              {/* TODAY'S TASKS */}

              <section className="tasks-section" id="tasks">
                <div className="section-heading">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '15px',
                    }}
                  >
                    <h2>Today's Tasks</h2>

                    <button
                      type="button"
                      className="cancel-button"
                      onClick={handleManualRollover}
                      disabled={isRollingOver}
                      style={{
                        fontSize: '12px',
                        padding: '4px 10px',
                      }}
                    >
                      {isRollingOver
                        ? 'Rolling over...'
                        : 'Rollover Incomplete Tasks'}
                    </button>
                  </div>

                  <span className="remaining-count">
                    {pendingTasks} remaining
                  </span>
                </div>

                {/* QUICK FILTER PILLS */}
                <div className="task-filter-pills">
                  {[
                    { id: 'all', label: 'All', count: tasks.length },
                    { id: 'pending', label: 'Pending', count: pendingTasks },
                    { id: 'high', label: 'High Priority', count: tasks.filter(t => t.priority === 'High').length },
                    { id: 'completed', label: 'Completed', count: completedTasks },
                  ].map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      className={`filter-pill ${taskFilter === filter.id ? 'active' : ''}`}
                      onClick={() => setTaskFilter(filter.id)}
                    >
                      {filter.label}
                      <span className="filter-pill-count">{filter.count}</span>
                    </button>
                  ))}
                </div>

                <div className="task-list">
                  {loadingTasks ? (
                    <div
                      className="tasks-loading-card"
                      role="status"
                      aria-live="polite"
                      aria-busy="true"
                    >
                      <div className="tasks-loading-header">
                        <div className="tasks-loading-orbit-wrap">
                          <span className="tasks-loading-orbit-ring" aria-hidden="true" />
                          <span className="tasks-loading-badge" aria-hidden="true">D</span>
                        </div>

                        <div>
                          <div className="tasks-loading-title-row">
                            <h3>Syncing today's tasks</h3>
                            <span className="profile-loading-dots" aria-hidden="true">
                              <span />
                              <span />
                              <span />
                            </span>
                          </div>
                          <p>Fetching your schedule, priorities, and completion status.</p>
                        </div>
                      </div>

                      <div className="profile-loading-progress" aria-hidden="true">
                        <div className="profile-loading-progress-bar" />
                      </div>

                      <div className="tasks-skeleton-list" aria-hidden="true">
                        {[0, 1, 2].map((index) => (
                          <div key={index} className="tasks-skeleton-row">
                            <span className="tasks-skeleton-check" />
                            <div className="tasks-skeleton-lines">
                              <span className="tasks-skeleton-line tasks-skeleton-title" />
                              <span className="tasks-skeleton-line tasks-skeleton-desc" />
                            </div>
                            <span className="tasks-skeleton-pill" />
                          </div>
                        ))}
                      </div>
                    </div>

                  ) : dashboardError ? (
                    <div className="empty-state">
                      <h3>Unable to load tasks</h3>
                      <p>{dashboardError}</p>

                      <button
                        type="button"
                        className="add-task-button"
                        onClick={() => window.location.reload()}
                      >
                        Try again
                      </button>
                    </div>

                  ) : filteredTasks.length > 0 ? (
                    filteredTasks.map((task) => (
                      <TaskItem
                        key={task.occurrenceId}
                        task={task}
                        onToggle={handleToggle}
                        onStart={handleStartTask}
                        onEdit={handleEditTask}
                        onPause={(id) => handlePauseResume(id, 'pause')}
                        onArchive={requestArchiveTask}
                        onDelete={requestDeleteTask}
                        completionFeedback={completionFeedback}
                        onCloseCompletionFeedback={() => setCompletionFeedback(null)}
                        isUpdating={
                          updatingTaskIds.includes(task.occurrenceId) ||
                          updatingTaskIds.includes(task.taskId)
                        }
                      />
                    ))

                  ) : tasks.length === 0 ? (
                    <div className="empty-state">
                      <div className="empty-state-icon">📋</div>
                      <h3>No tasks yet</h3>
                      <p>Add your first task to get started and keep your daily workflow on track.</p>
                      <button
                        type="button"
                        className="add-task-button"
                        style={{ marginTop: '16px' }}
                        onClick={handleOpenCreateForm}
                      >
                        <span>+</span> Add New Task
                      </button>
                    </div>
                  ) : (
                    <div className="empty-state">
                      <div className="empty-state-icon">📋</div>
                      <h3>No tasks match this filter</h3>
                      <p>You don't have any tasks matching your selected filter view right now.</p>
                    </div>
                  )}
                </div>
              </section>
                </>
              )}
            </>
          )}


          {/* ================= TASK HISTORY ================= */}

          {activeView === 'history' && (
            <section className="tasks-section" style={{ marginTop: '10px' }}>
              <div className="section-heading">
                <div>
                  <h2>Task History</h2>
                  <p>Review your accomplishments across different time periods. (Read-only)</p>
                </div>
              </div>

              {/* HISTORY FILTER TABS */}
              <div className="task-filter-pills" style={{ marginBottom: '20px' }}>
                {[
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'last_7_days', label: 'Last 7 Days' },
                  { id: 'custom', label: 'Custom Range' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`filter-pill ${historyRange === tab.id ? 'active' : ''}`}
                    onClick={() => {
                      setHistoryRange(tab.id)
                      setActionError('')
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* CUSTOM RANGE PICKER */}
              {historyRange === 'custom' && (
                <div
                  style={{
                    display: 'flex',
                    gap: '15px',
                    alignItems: 'center',
                    marginBottom: '20px',
                    padding: '15px',
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '13px' }}>
                    Start Date
                    <input
                      type="date"
                      value={historyStartDate}
                      onChange={(e) => setHistoryStartDate(e.target.value)}
                      style={{ padding: '6px', borderRadius: '6px', border: '1px solid var(--color-border)' }}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '13px' }}>
                    End Date
                    <input
                      type="date"
                      value={historyEndDate}
                      onChange={(e) => setHistoryEndDate(e.target.value)}
                      style={{ padding: '6px', borderRadius: '6px', border: '1px solid var(--color-border)' }}
                    />
                  </label>
                </div>
              )}

              <div className="task-list">
                {loadingHistory ? (
                  <div className="empty-state">
                    <p>Loading history...</p>
                  </div>
                ) : historyData.length > 0 ? (
                  historyData.map((item) => {
                    const task = item.task || {}
                    const completedTime = item.completed_at
                      ? new Date(item.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : ''

                    return (
                      <div key={item.id} className="task-item task-completed">
                        <div className="task-content">
                          <h3 className="completed">{task.title || 'Untitled Task'}</h3>
                          <p>{task.description || 'No description added.'}</p>

                          <div
                            className="task-metadata-row"
                            style={{
                              display: 'flex',
                              gap: '8px',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              marginTop: '10px',
                              fontSize: '12px',
                            }}
                          >
                            {task.priority && (
                              <span className={`priority-badge priority-${task.priority.toLowerCase()}`}>
                                {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
                              </span>
                            )}
                            <span className="task-status status-done">✓ Completed</span>
                            <span style={{ color: 'var(--color-muted)' }}>
                              <strong>Occurrence Date:</strong> {item.occurrence_date}
                            </span>
                            {completedTime && (
                              <span style={{ color: 'var(--color-muted)' }}>
                                <strong>Completed at:</strong> {completedTime}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })
                ) : (
                  <div className="empty-state">
                    <div className="empty-state-icon">🕒</div>
                    <h3>No completed tasks found</h3>
                    <p>You haven't completed any tasks in this time range yet. Keep up the momentum!</p>
                  </div>
                )}
              </div>
            </section>
          )}


          {/* ================= WEEKLY REVIEW ================= */}

          {activeView === 'weekly' && (
            <section className="tasks-section" style={{ marginTop: '10px' }}>
              <div className="section-heading">
                <div>
                  <h2>Weekly Review</h2>
                  <p>Reflect on your accomplishments and track your momentum over the past 7 days.</p>
                </div>
              </div>

              {loadingWeekly ? (
                <div className="empty-state">
                  <p>Loading weekly review summary...</p>
                </div>
              ) : weeklyData ? (
                <div>
                  {/* SUMMARY CARDS GRID */}
                  <div className="summary-grid" style={{ marginBottom: '25px' }}>
                    <div className="summary-card summary-total">
                      <div className="summary-card-top">
                        <span>Total Tasks</span>
                        <span className="summary-indicator" />
                      </div>
                      <strong>{weeklyData.total_tasks}</strong>
                      <p>Assigned over the past 7 days</p>
                    </div>

                    <div className="summary-card summary-completed">
                      <div className="summary-card-top">
                        <span>Completed</span>
                        <span className="summary-indicator" />
                      </div>
                      <strong>{weeklyData.completed_tasks}</strong>
                      <p>{weeklyData.completion_rate}% completion rate</p>
                    </div>

                    <div className="summary-card summary-pending">
                      <div className="summary-card-top">
                        <span>High Priority Done</span>
                        <span className="summary-indicator" />
                      </div>
                      <strong>{weeklyData.high_priority_completed}</strong>
                      <p>Critical tasks finished</p>
                    </div>
                  </div>

                  {/* DAILY BREAKDOWN WITH VISUAL GRAPHIC CHART */}
                  <div
                    style={{
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '12px',
                      padding: '24px',
                      marginBottom: '20px',
                    }}
                  >
                    <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '16px', color: 'var(--color-text)' }}>
                      Daily Breakdown ({weeklyData.start_date} to {weeklyData.end_date})
                    </h3>

                    <div style={{ display: 'grid', gap: '14px' }}>
                      {(weeklyData.daily_breakdown || []).map((day) => {
                        const rate = day.total > 0 ? Math.round((day.completed / day.total) * 100) : 0
                        return (
                          <div
                            key={day.date}
                            style={{
                              background: 'var(--color-background)',
                              border: '1px solid var(--color-border)',
                              borderRadius: '10px',
                              padding: '14px 16px',
                              display: 'grid',
                              gap: '8px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                              <span style={{ fontWeight: '600' }}>{day.date}</span>
                              <div style={{ display: 'flex', gap: '12px', color: 'var(--color-muted)' }}>
                                <span>Completed: <strong>{day.completed} / {day.total}</strong></span>
                                <span>({rate}%)</span>
                              </div>
                            </div>

                            {/* Graphical Progress Bar Chart */}
                            <div
                              style={{
                                width: '100%',
                                height: '8px',
                                background: 'var(--color-border)',
                                borderRadius: '4px',
                                overflow: 'hidden',
                                position: 'relative',
                              }}
                            >
                              <div
                                style={{
                                  width: `${rate}%`,
                                  height: '100%',
                                  background: rate === 100 ? 'var(--color-success)' : 'var(--color-primary)',
                                  borderRadius: '4px',
                                  transition: 'width 0.4s ease',
                                }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* WEEKLY OBSERVATIONS */}
                  <div
                    style={{
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '12px',
                      padding: '24px',
                      marginBottom: '20px',
                    }}
                  >
                    <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '12px', color: 'var(--color-text)' }}>
                      Weekly Observations
                    </h3>
                    <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--color-muted)', fontSize: '13.5px', lineHeight: '1.6' }}>
                      <li>You maintained a {weeklyData.completion_rate}% completion rate over the past 7 days.</li>
                      <li>{weeklyData.high_priority_completed} high-priority critical tasks were successfully finalized.</li>
                      <li>Review your daily progress bars above to spot your peak productivity windows.</li>
                    </ul>
                  </div>

                  {/* REFLECTION SECTION */}
                  <div
                    style={{
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '12px',
                      padding: '24px',
                      marginBottom: '20px',
                    }}
                  >
                    <h3 style={{ fontSize: '15px', fontWeight: '600', marginBottom: '8px', color: 'var(--color-text)' }}>
                      Reflection
                    </h3>
                    <p style={{ color: 'var(--color-muted)', fontSize: '13px', marginBottom: '16px' }}>
                      What went well this week? Your notes are saved automatically on this device.
                    </p>

                    <textarea
                      rows="3"
                      placeholder="Highlight your wins, flow states, or key takeaways from the week..."
                      defaultValue={localStorage.getItem(`dayflow_reflection_${weeklyData.start_date}`) || ''}
                      onBlur={(e) => localStorage.setItem(`dayflow_reflection_${weeklyData.start_date}`, e.target.value)}
                      style={{
                        width: '100%',
                        padding: '12px',
                        border: '1px solid var(--color-border)',
                        borderRadius: '8px',
                        background: 'var(--color-background)',
                        color: 'var(--color-text)',
                        fontSize: '13px',
                        fontFamily: 'inherit',
                        resize: 'vertical',
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-state-icon">📊</div>
                  <h3>No data available</h3>
                  <p>Could not load your weekly summary. Try again later.</p>
                </div>
              )}
            </section>
          )}


          {/* ================= SCHEDULED TASKS ================= */}

          {activeView === 'scheduled' && (
            <section
              className="tasks-section"
              style={{ marginTop: '10px' }}
            >
              <div className="section-heading">
                <div>
                  <h2>Scheduled Tasks</h2>
                  <p>
                    Active tasks assigned to future dates. They will move into Today's Tasks when their scheduled date arrives.
                  </p>
                </div>

                <span className="remaining-count">
                  {scheduledTasks.length} scheduled
                </span>
              </div>

              <div className="task-list">
                {loadingTaskDefinitions ? (
                  <div className="empty-state">
                    <p>Loading scheduled tasks...</p>
                  </div>

                ) : dashboardError ? (
                  <div className="empty-state">
                    <h3>Unable to load scheduled tasks</h3>
                    <p>{dashboardError}</p>

                    <button
                      type="button"
                      className="add-task-button"
                      onClick={() => window.location.reload()}
                    >
                      Try again
                    </button>
                  </div>

                ) : scheduledTasks.length > 0 ? (
                  scheduledTasks.map((task) => (
                    <ScheduledTaskItem
                      key={task.taskId}
                      task={task}
                      onEdit={handleEditTask}
                      onPause={(id) => handlePauseResume(id, 'pause')}
                      onArchive={requestArchiveTask}
                      onDelete={requestDeleteTask}
                      isUpdating={updatingTaskIds.includes(task.taskId)}
                    />
                  ))

                ) : (
                  <div className="empty-state">
                    <div className="empty-state-icon">◷</div>
                    <h3>No scheduled tasks</h3>
                    <p>Tasks you schedule for a future date will appear here.</p>
                    <button
                      type="button"
                      className="add-task-button"
                      style={{ marginTop: '16px' }}
                      onClick={handleOpenCreateForm}
                    >
                      <span>+</span> Add New Task
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}


          {/* ================= PAUSED TASKS ================= */}

          {activeView === 'paused' && (
            <section
              className="tasks-section"
              style={{ marginTop: '10px' }}
            >
              <div className="section-heading">
                <div>
                  <h2>Paused Tasks</h2>
                  <p>
                    Tasks you have temporarily stopped. Resume them anytime or delete them.
                  </p>
                </div>

                <span className="remaining-count">
                  {pausedTasks.length} paused
                </span>
              </div>

              <div className="task-list">
                {loadingTaskDefinitions ? (
                  <div className="empty-state">
                    <p>Loading paused tasks...</p>
                  </div>

                ) : pausedTasks.length > 0 ? (
                  pausedTasks.map((task) => (
                    <PausedTaskItem
                      key={task.taskId}
                      task={task}
                      onEdit={handleEditTask}
                      onResume={(id) => handlePauseResume(id, 'resume')}
                      onArchive={requestArchiveTask}
                      onDelete={requestDeleteTask}
                      isUpdating={updatingTaskIds.includes(task.taskId)}
                    />
                  ))

                ) : (
                  <div className="empty-state">
                    <div className="empty-state-icon">Ⅱ</div>
                    <h3>No paused tasks</h3>
                    <p>Tasks you pause will appear here.</p>
                  </div>
                )}
              </div>
            </section>
          )}


          {/* ================= ARCHIVED TASKS ================= */}

          {activeView === 'archived' && (
            <section
              className="tasks-section"
              style={{ marginTop: '10px' }}
            >
              <div className="section-heading">
                <div>
                  <h2>Archived Tasks</h2>
                  <p>
                    Tasks moved out of your active workspace. Restore or delete them anytime.
                  </p>
                </div>

                <span className="remaining-count">
                  {archivedTasks.length} archived
                </span>
              </div>

              <div className="task-list">
                {loadingTaskDefinitions ? (
                  <div className="empty-state">
                    <p>Loading archived tasks...</p>
                  </div>

                ) : archivedTasks.length > 0 ? (
                  archivedTasks.map((task) => (
                    <ArchivedTaskItem
                      key={task.taskId}
                      task={task}
                      onRestore={handleUnarchiveTask}
                      onDelete={requestDeleteTask}
                      isUpdating={updatingTaskIds.includes(task.taskId)}
                    />
                  ))

                ) : (
                  <div className="empty-state">
                    <div className="empty-state-icon">▤</div>
                    <h3>No archived tasks</h3>
                    <p>Tasks you archive will appear here.</p>
                  </div>
                )}
              </div>
            </section>
          )}


          {/* ================= SETTINGS ================= */}

          {activeView === 'settings' && (
            <section
              className="tasks-section"
              style={{ marginTop: '10px' }}
            >
              <div className="section-heading">
                <div>
                  <h2>Settings & Integrations</h2>
                  <p>
                    Manage your account settings and notification preferences.
                  </p>
                </div>
              </div>

              {/* DISPLAY / APP THEME CARD */}

              <div
                style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '12px',
                  padding: '24px',
                  marginTop: '15px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '15px',
                  }}
                >
                  <div>
                    <h3
                      style={{
                        fontSize: '16px',
                        fontWeight: '600',
                        marginBottom: '6px',
                        color: 'var(--color-text)',
                      }}
                    >
                      Display / App Theme
                    </h3>

                    <p
                      style={{
                        color: 'var(--color-muted)',
                        fontSize: '14px',
                        margin: 0,
                      }}
                    >
                      Configure how Daily Flow looks across your workspace.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="cancel-button"
                    aria-expanded={displaySectionOpen}
                    onClick={() => setDisplaySectionOpen((open) => !open)}
                  >
                    {displaySectionOpen ? 'Hide Theme Options' : 'Display / App Theme'}
                  </button>
                </div>

                {displaySectionOpen && (
                  <div
                    style={{
                      marginTop: '18px',
                      paddingTop: '18px',
                      borderTop: '1px solid var(--color-border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '15px',
                    }}
                  >
                    <div>
                      <h4
                        style={{
                          fontSize: '14px',
                          fontWeight: '600',
                          marginBottom: '4px',
                          color: 'var(--color-text)',
                        }}
                      >
                        Appearance Mode
                      </h4>

                      <p
                        style={{
                          color: 'var(--color-muted)',
                          fontSize: '13px',
                          margin: 0,
                        }}
                      >
                        Switch between light and dark themes for your workspace.
                      </p>
                    </div>

                    <button
                      type="button"
                      className="add-task-button"
                      onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                    >
                      {theme === 'light' ? '🌙 Switch to Dark' : '☀️ Switch to Light'}
                    </button>
                  </div>
                )}
              </div>

              {/* NOTIFICATIONS PREFERENCES (EMAIL, PUSH & TELEGRAM) */}

              <div
                style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '12px',
                  padding: '24px',
                  marginTop: '15px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '15px',
                  }}
                >
                  <div>
                    <h3
                      style={{
                        fontSize: '16px',
                        fontWeight: '600',
                        marginBottom: '6px',
                        color: 'var(--color-text)',
                      }}
                    >
                      Notifications
                    </h3>

                    <p
                      style={{
                        color: 'var(--color-muted)',
                        fontSize: '14px',
                        margin: 0,
                      }}
                    >
                      Choose how you receive reminders via Email, Push, and Telegram.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="add-task-button"
                    aria-expanded={notificationsSectionOpen}
                    onClick={() => {
                      setNotificationSavedNote('')
                      setNotificationsSectionOpen((open) => !open)
                    }}
                  >
                    {notificationsSectionOpen ? 'Close Preferences' : 'Enable Notifications'}
                  </button>
                </div>

                {notificationsSectionOpen && (
                  <div
                    style={{
                      marginTop: '20px',
                      paddingTop: '20px',
                      borderTop: '1px solid var(--color-border)',
                      display: 'grid',
                      gap: '20px',
                    }}
                  >
                    {/* EMAIL CHANNEL */}
                    <div
                      style={{
                        padding: '16px',
                        borderRadius: '10px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        display: 'grid',
                        gap: '12px',
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          fontWeight: '600',
                          fontSize: '14px',
                          color: 'var(--color-text)',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={emailRemindersEnabled}
                          onChange={(e) => setEmailRemindersEnabled(e.target.checked)}
                        />
                        Email Notifications
                      </label>

                      <p style={{ color: 'var(--color-muted)', fontSize: '13px', margin: 0 }}>
                        Receive task reminders and summaries in your inbox.
                      </p>

                      {emailRemindersEnabled && (
                        <input
                          type="email"
                          value={notificationEmail}
                          onChange={(e) => setNotificationEmail(e.target.value)}
                          placeholder="you@example.com"
                          style={{
                            maxWidth: '340px',
                            padding: '9px 12px',
                            borderRadius: '8px',
                            border: '1px solid var(--color-border)',
                            background: 'var(--color-surface)',
                            color: 'var(--color-text)',
                            fontSize: '13px',
                          }}
                        />
                      )}
                    </div>

                    {/* PUSH CHANNEL */}
                    <div
                      style={{
                        padding: '16px',
                        borderRadius: '10px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        display: 'grid',
                        gap: '8px',
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          fontWeight: '600',
                          fontSize: '14px',
                          color: 'var(--color-text)',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={pushRemindersEnabled}
                          onChange={(e) => setPushRemindersEnabled(e.target.checked)}
                        />
                        Push Notifications
                      </label>

                      <p style={{ color: 'var(--color-muted)', fontSize: '13px', margin: 0 }}>
                        Get instant browser or device alerts when reminder times arrive.
                      </p>
                    </div>

                    {/* TELEGRAM CHANNEL */}
                    <div
                      style={{
                        padding: '16px',
                        borderRadius: '10px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      <h4
                        style={{
                          fontSize: '14px',
                          fontWeight: '600',
                          marginBottom: '6px',
                          color: 'var(--color-text)',
                        }}
                      >
                        Telegram Notifications
                      </h4>

                      <p
                        style={{
                          color: 'var(--color-muted)',
                          fontSize: '13px',
                          marginBottom: '14px',
                        }}
                      >
                        Connect your Telegram account to receive instant task reminders and updates directly on your phone.
                      </p>

                      <div
                        style={{
                          display: 'flex',
                          gap: '12px',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                        }}
                      >
                        <button
                          type="button"
                          className="add-task-button"
                          onClick={handleGenerateTelegramLink}
                          disabled={isGeneratingTelegramLink}
                        >
                          {isGeneratingTelegramLink
                            ? 'Generating Link...'
                            : 'Link Telegram Account'}
                        </button>

                        <button
                          type="button"
                          className="cancel-button"
                          onClick={handleTestTelegram}
                          disabled={isSendingTestTelegram}
                        >
                          {isSendingTestTelegram
                            ? 'Sending Test...'
                            : 'Send Test Notification'}
                        </button>
                      </div>

                      {telegramLinkUrl && (
                        <div
                          style={{
                            marginTop: '16px',
                            padding: '14px',
                            background: 'var(--color-surface)',
                            borderRadius: '8px',
                            border: '1px solid var(--color-border)',
                          }}
                        >
                          <p
                            style={{
                              fontSize: '13px',
                              fontWeight: '500',
                              marginBottom: '6px',
                              color: 'var(--color-text)',
                            }}
                          >
                            Click the link below to open your bot in Telegram and complete linking:
                          </p>

                          <a
                            href={telegramLinkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              color: 'var(--color-primary)',
                              wordBreak: 'break-all',
                              fontSize: '13px',
                              fontWeight: '600',
                              textDecoration: 'underline',
                            }}
                          >
                            {telegramLinkUrl}
                          </a>
                        </div>
                      )}
                    </div>

                    {/* SAVE NOTIFICATION PREFERENCES */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <button
                        type="button"
                        className="add-task-button"
                        onClick={() => {
                          setNotificationSavedNote('Notification channel preferences updated.')
                          setToastMessage('Notification preferences updated.')
                        }}
                      >
                        Save Preferences
                      </button>

                      {notificationSavedNote && (
                        <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                          {notificationSavedNote}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}


          <footer className="dashboard-footer">
            <span className="footer-brand">DailyFlow</span>
            <span className="footer-tagline">
              Small steps. Consistent progress.
            </span>
          </footer>
        </main>

        <ConfirmationModal
          confirmation={confirmation}
          isBusy={isConfirmingAction}
          onConfirm={handleConfirmAction}
          onCancel={handleCancelConfirmation}
        />
      </div>
    </GoogleOAuthProvider>
  )
}

export default App