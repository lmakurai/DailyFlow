# DailyFlow — Personal Task & Reminder Management Application

**Organize your tasks. Manage your time. Stay on track.**

DailyFlow is a full-stack task and reminder management application designed to help users organize daily activities, manage scheduled tasks, and receive timely reminders through integrated notification channels.

The application combines a React frontend with a Python FastAPI backend and Supabase database services, alongside Telegram and browser push notification integrations.

**Live Application:** https://dailyflowtm.vercel.app

---

## Key Features

- **Task Management:** Organize and manage daily tasks and scheduled activities.
- **User Authentication:** Secure user access and profile management.
- **Reminder Management:** Create and manage reminders for important activities.
- **Telegram Notifications:** Receive reminder notifications through Telegram.
- **Browser Push Notifications:** Get notifications directly through supported browsers.
- **Progressive Web App (PWA):** Application support for an installable web experience.
- **User Profiles:** Manage individual user information and preferences.

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React, JavaScript, Vite |
| Backend | Python, FastAPI |
| Database | Supabase, PostgreSQL |
| Authentication | Google Authentication, Supabase |
| Notifications | Telegram Bot API, Web Push |
| Development Tools | Git, GitHub, VS Code |

## Project Architecture

DailyFlow uses a separated frontend and backend structure.

- **Frontend:** Handles the user interface, application interactions, authentication interface, and communication with backend services.
- **Backend:** Handles application logic, authentication-related operations, reminder processing, and Telegram integrations.
- **Database:** Supabase provides database services and application data management.
- **Notification Layer:** Telegram and browser push integrations support reminder delivery.

## Project Structure

```text
DailyFlow/
│
├── app/
│   ├── auth.py
│   ├── main.py
│   ├── reminder_worker.py
│   ├── reminders.py
│   ├── supabase_client.py
│   ├── telegram_bot.py
│   ├── telegram_linking.py
│   └── telegram_listener.py
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── .gitignore
├── app_start_up.py
└── requirements.txt
```

## Local Development Setup

### Prerequisites

- Python
- Node.js and npm
- Git
- Supabase project credentials
- Telegram bot credentials

### Clone the Repository

```bash
git clone https://github.com/lmakurai/DailyFlow.git
cd DailyFlow
```

### Backend Setup

Create and activate a Python virtual environment:

```bash
python -m venv .venv
```

Install backend dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables using your local environment configuration.

### Frontend Setup

Navigate to the frontend directory:

```bash
cd frontend
npm install
```

Configure the frontend environment variables required by the application.

### Running the Application

Start the backend and frontend using their respective development commands configured in the project.

Refer to the application configuration and package scripts for the exact startup commands.

## Environment Configuration

DailyFlow requires configuration for its backend, database, authentication, and notification integrations.

Keep all credentials and private configuration values in local environment files.

**Never commit `.env` files, private API keys, service-role keys, passwords, or Telegram bot tokens to GitHub.**

## Live Application

Explore DailyFlow:

https://dailyflowtm.vercel.app

## Developer

**Lemmy Goodlive**

Full-Stack Software Engineering Fellow | Python Developer

GitHub: https://github.com/lmakurai

---

*DailyFlow is a practical software engineering project developed to apply full-stack development concepts, backend integration, database management, and notification systems to an everyday productivity problem.*
