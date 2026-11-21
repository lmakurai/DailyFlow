import logging

import os
import re

import secrets

from contextlib import asynccontextmanager



from fastapi import FastAPI, Depends, HTTPException, Query, Request

from fastapi.middleware.cors import CORSMiddleware

from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from pydantic import BaseModel, EmailStr

from typing import Literal

from datetime import datetime, date, time, timezone, timedelta

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from uuid import UUID



from telegram import Update

from telegram.ext import Application, CommandHandler



from app.telegram_bot import (

    TELEGRAM_BOT_TOKEN,

    send_telegram_message,

    start_command,

)

from app.telegram_linking import generate_link_token

from app.supabase_client import get_supabase_client

from app.auth import router as auth_router, LoginRequest



TELEGRAM_WEBHOOK_URL = os.getenv("TELEGRAM_WEBHOOK_URL")

TELEGRAM_WEBHOOK_SECRET = os.getenv("TELEGRAM_WEBHOOK_SECRET")



logger = logging.getLogger(__name__)





@asynccontextmanager

async def lifespan(app: FastAPI):

    """

    Start the Telegram bot application and register its webhook

    when webhook configuration is supplied.

    """

    app.state.telegram_application = None



    webhook_is_configured = bool(

        TELEGRAM_WEBHOOK_URL or TELEGRAM_WEBHOOK_SECRET

    )



    if not webhook_is_configured:

        logger.info(

            "Telegram webhook is not configured. "

            "The API will start without a Telegram webhook."

        )

        yield

        return



    if not TELEGRAM_BOT_TOKEN:

        raise RuntimeError(

            "TELEGRAM_BOT_TOKEN is required for Telegram webhook mode."

        )



    if not TELEGRAM_WEBHOOK_URL or not TELEGRAM_WEBHOOK_SECRET:

        raise RuntimeError(

            "Both TELEGRAM_WEBHOOK_URL and TELEGRAM_WEBHOOK_SECRET "

            "must be configured."

        )



    if not TELEGRAM_WEBHOOK_URL.startswith("https://"):

        raise RuntimeError(

            "TELEGRAM_WEBHOOK_URL must use HTTPS."

        )



    if (

        len(TELEGRAM_WEBHOOK_SECRET) > 256

        or not TELEGRAM_WEBHOOK_SECRET

        or not all(

            character.isascii()

            and (character.isalnum() or character in "_-")

            for character in TELEGRAM_WEBHOOK_SECRET

        )

    ):

        raise RuntimeError(

            "TELEGRAM_WEBHOOK_SECRET must contain 1-256 characters "

            "using only letters, numbers, underscores, or hyphens."

        )



    telegram_application = (

        Application.builder()

        .token(TELEGRAM_BOT_TOKEN)

        .build()

    )



    telegram_application.add_handler(

        CommandHandler("start", start_command)

    )



    await telegram_application.initialize()



    try:

        await telegram_application.start()



        app.state.telegram_application = telegram_application



        await telegram_application.bot.set_webhook(

            url=TELEGRAM_WEBHOOK_URL,

            secret_token=TELEGRAM_WEBHOOK_SECRET,

            allowed_updates=["message"],

        )



        logger.info("Telegram webhook registered successfully.")



        yield



    finally:

        app.state.telegram_application = None



        if telegram_application.running:

            await telegram_application.stop()



        await telegram_application.shutdown()





app = FastAPI(

    title="Daily Task Manager API",

    description="Backend API for managing daily tasks.",

    version="1.3.0",

    lifespan=lifespan,

)



# Enable CORS so your Vite frontend can talk to FastAPI

# Enable CORS for local development and production frontend

app.add_middleware(

    CORSMiddleware,

    allow_origins=[

        "http://localhost:5173",

        "http://127.0.0.1:5173",

        "https://dailyflowtm.vercel.app",

    ],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],

)



# Include authentication routers (Email/Password & Google Auth)

app.include_router(auth_router)



security = HTTPBearer(scheme_name="Bearer Authentication")





# ============================================================

# AUTHENTICATION

# ============================================================



def get_current_user(

    credentials: HTTPAuthorizationCredentials = Depends(security)

):

    access_token = credentials.credentials

    client = get_supabase_client(access_token)



    try:

        response = client.auth.get_user(access_token)



        return {

            "user_id": response.user.id,

            "email": response.user.email,

            "username": username,

            "client": client

        }



    except Exception as error:

        print("AUTHENTICATION ERROR:", repr(error))

        raise HTTPException(

            status_code=401,

            detail="Authentication failed. Check terminal."

        )





# ============================================================

# USER TIMEZONE

# ============================================================



def get_user_timezone(user) -> ZoneInfo:

    try:

        profile_response = (

            user["client"]

            .table("profiles")

            .select("timezone")

            .eq("id", user["user_id"])

            .single()

            .execute()

        )



        timezone_name = profile_response.data["timezone"]



        if not timezone_name:

            raise ValueError("Timezone is missing from the user profile.")



        return ZoneInfo(timezone_name)



    except (KeyError, TypeError, ValueError, ZoneInfoNotFoundError) as error:

        print("USER TIMEZONE ERROR:", repr(error))

        raise HTTPException(

            status_code=500,

            detail="Could not determine your saved timezone."

        )



    except Exception as error:

        print("PROFILE LOOKUP ERROR:", repr(error))

        raise HTTPException(

            status_code=500,

            detail="Could not retrieve your profile timezone."

        )





# ============================================================

# DATA MODELS

# ============================================================



class TaskCreate(BaseModel):

    title: str

    description: str | None = None

    priority: Literal["normal", "high"] = "normal"

    reminder_time: time | None = None

    reminder_date: date | None = None





class TaskUpdate(BaseModel):

    title: str | None = None

    description: str | None = None

    priority: Literal["normal", "high"] | None = None

    reminder_time: time | None = None

    reminder_date: date | None = None





class RecurringTaskCreate(BaseModel):

    title: str

    description: str | None = None

    priority: Literal["normal", "high"] = "normal"

    frequency: Literal["daily", "weekly"]

    weekdays: list[int] | None = None

    starts_on: date

    ends_on: date | None = None

    reminder_time: time | None = None





class TaskRecurrenceUpdate(BaseModel):

    title: str

    description: str | None = None

    priority: Literal["normal", "high"] = "normal"



    is_recurring: bool



    frequency: Literal["daily", "weekly"] | None = None

    weekdays: list[int] | None = None

    starts_on: date | None = None

    ends_on: date | None = None



    reminder_time: time | None = None

    reminder_date: date | None = None





class OccurrenceReminderUpdate(BaseModel):

    reminder_time: time | None





class UserRegisterRequest(BaseModel):

    email: EmailStr

    password: str

    username: str


class UsernameUpdateRequest(BaseModel):

    username: str





# ============================================================

# HOME

# ============================================================



@app.get("/")

def home():

    return {

        "message": "Daily Task Manager API is running!"

    }





# ============================================================

# LOGIN & REGISTER

# ============================================================

@app.post("/auth/login")

def login(credentials: LoginRequest):

    try:

        client = get_supabase_client()

        response = client.auth.sign_in_with_password({

            "email": credentials.email,

            "password": credentials.password

        })



        if not response or not response.session:

            raise HTTPException(status_code=401, detail="Invalid email or password.")



        return {

            "access_token": response.session.access_token,

            "email": credentials.email

        }

    except Exception as e:

        raise HTTPException(status_code=400, detail="Invalid email or password.")





@app.post("/auth/register")

def register_user(payload: UserRegisterRequest):

    try:

        client = get_supabase_client()



        username = payload.username.strip().lower()

        if not re.fullmatch(r"[a-z0-9_]{3,24}", username):
            raise HTTPException(
                status_code=422,
                detail="Username must be 3–24 characters and contain only letters, numbers, or underscores."
            )

        response = client.auth.sign_up({
            "email": payload.email,
            "password": payload.password,
            "options": {"data": {"username": username}}
        })



        if not response.user:

            raise HTTPException(

                status_code=400, 

                detail="Could not register user. Email may already be in use."

            )



        try:

            default_display_name = payload.email.split("@")[0]

            client.table("profiles").insert({

                "id": response.user.id,

                "display_name": default_display_name,

                "username": username,

                "timezone": "Africa/Lagos"

            }).execute()

        except Exception as profile_err:

            print("Profile creation note:", profile_err)



        return {

            "message": "User registered successfully. Please log in.",

            "user_id": response.user.id,

            "email": response.user.email

        }

    except Exception as e:

        error_message = str(e)

        if "already registered" in error_message.lower() or "already exists" in error_message.lower():

            error_message = "This email is already registered. Please sign in instead."



        raise HTTPException(status_code=400, detail=error_message)





# ============================================================

# USER PROFILE

# ============================================================


@app.get("/me")
def get_my_profile(user=Depends(get_current_user)):
    try:
        response = (
            user["client"]
            .table("profiles")
            .select("id, username, display_name, timezone")
            .eq("id", user["user_id"])
            .limit(1)
            .execute()
        )

        profile = response.data[0] if response.data else {}

        return {
            "user_id": user["user_id"],
            "email": user["email"],
            "username": profile.get("username"),
            "display_name": profile.get("display_name"),
            "timezone": profile.get("timezone")
        }

    except Exception as error:
        print("PROFILE RETRIEVAL ERROR:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve your profile."
        )


@app.patch("/me/username")
def update_my_username(
    payload: UsernameUpdateRequest,
    user=Depends(get_current_user)
):
    username = payload.username.strip().lower()

    if not re.fullmatch(r"[a-z0-9_]{3,24}", username):
        raise HTTPException(
            status_code=422,
            detail="Username must be 3–24 characters and contain only letters, numbers, or underscores."
        )

    try:
        response = (
            user["client"]
            .table("profiles")
            .upsert(
                {
                    "id": user["user_id"],
                    "username": username,
                    "display_name": username,
                    "timezone": "Africa/Lagos"
                },
                on_conflict="id"
            )
            .execute()
        )

        profile = response.data[0] if response.data else {"username": username}

        return {
            "message": "Username saved successfully.",
            "username": profile.get("username", username)
        }

    except Exception as error:
        error_text = str(error).lower()
        error_code = getattr(error, "code", None)

        if (
            error_code == "23505"
            or "profiles_username_unique" in error_text
            or "duplicate key" in error_text
        ):
            raise HTTPException(
                status_code=409,
                detail="That username is already taken. Please choose another."
            )

        print("USERNAME UPDATE ERROR:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to save your username. Please try again."
        )


# ============================================================


# GET USER TASKS

# ============================================================



@app.get("/my-tasks")

def get_my_tasks(user=Depends(get_current_user)):

    response = (

        user["client"]

        .table("tasks")

        .select(

            "*, recurrence_rule:recurrence_rules(*)"

        )

        .execute()

    )



    return {

        "message": "Tasks retrieved successfully",

        "tasks": response.data

    }





# ============================================================

# CREATE TASK

# ============================================================



@app.post("/tasks")

def create_task(

    task: TaskCreate,

    user=Depends(get_current_user)

):

    user_timezone = get_user_timezone(user)

    today = datetime.now(user_timezone).date()



    if (task.reminder_date is None) != (task.reminder_time is None):

        raise HTTPException(

            status_code=400,

            detail="Reminder Date and Reminder Time must both be supplied or both be empty."

        )



    if task.reminder_date and task.reminder_date < today:

        raise HTTPException(

            status_code=400,

            detail="Reminder Date cannot be in the past."

        )



    occurrence_date = task.reminder_date or today



    try:

        response = (

            user["client"]

            .rpc(

                "create_task_with_occurrence",

                {

                    "p_title": task.title,

                    "p_description": task.description,

                    "p_priority": task.priority,

                    "p_occurrence_date": occurrence_date.isoformat(),

                    "p_reminder_time": (

                        task.reminder_time.isoformat()

                        if task.reminder_time

                        else None

                    ),

                    "p_reminder_date": (

                        task.reminder_date.isoformat()

                        if task.reminder_date

                        else None

                    )

                }

            )

            .execute()

        )



        return {

            "message": "Task and first occurrence created successfully",

            **response.data

        }



    except Exception as error:

        print("TASK CREATION ERROR:", repr(error))

        raise HTTPException(

            status_code=500,

            detail="Could not create the task. Please try again."

        )





# ============================================================

# UPDATE TASK

# ============================================================



@app.patch("/tasks/{task_id}")

def update_task(

    task_id: UUID,

    task: TaskUpdate,

    user=Depends(get_current_user)

):

    client = user["client"]



    updates = task.model_dump(

        mode="json",

        exclude_unset=True

    )



    if not updates:

        raise HTTPException(

            status_code=400,

            detail="No update fields provided"

        )



    if "title" in updates:

        if not updates["title"] or not updates["title"].strip():

            raise HTTPException(

                status_code=400,

                detail="Task title cannot be empty"

            )



    existing_response = (

        client

        .table("tasks")

        .select("*")

        .eq("id", str(task_id))

        .maybe_single()

        .execute()

    )



    existing_task = existing_response.data



    if not existing_task:

        raise HTTPException(

            status_code=404,

            detail="Task not found"

        )



    reminder_date_was_updated = "reminder_date" in updates

    reminder_time_was_updated = "reminder_time" in updates



    reminder_schedule_was_updated = (

        reminder_date_was_updated or reminder_time_was_updated

    )



    ordinary_updates = {

        key: value

        for key, value in updates.items()

        if key not in ("reminder_date", "reminder_time")

    }



    user_timezone = get_user_timezone(user)

    today = datetime.now(user_timezone).date()



    if reminder_schedule_was_updated:



        effective_date = (

            updates["reminder_date"]

            if reminder_date_was_updated

            else existing_task.get("reminder_date")

        )



        effective_time = (

            updates["reminder_time"]

            if reminder_time_was_updated

            else existing_task.get("reminder_time")

        )



        if effective_date is None and effective_time is not None:



            if reminder_date_was_updated:

                raise HTTPException(

                    status_code=400,

                    detail="Reminder Date and Reminder Time must both be supplied or both be empty."

                )



            pending_response = (

                client

                .table("task_occurrences")

                .select("occurrence_date")

                .eq("task_id", str(task_id))

                .eq("is_completed", False)

                .eq("has_reminder_override", False)

                .gte("occurrence_date", today.isoformat())

                .order("occurrence_date")

                .limit(1)

                .execute()

            )



            if pending_response.data:

                effective_date = pending_response.data[0]["occurrence_date"]

            else:

                effective_date = today.isoformat()



        if (effective_date is None) != (effective_time is None):

            raise HTTPException(

                status_code=400,

                detail="Reminder Date and Reminder Time must both be supplied or both be empty."

            )



        if effective_date is not None:

            effective_date_object = date.fromisoformat(effective_date)



            if effective_date_object < today:

                raise HTTPException(

                    status_code=400,

                    detail="Reminder Date cannot be in the past."

                )



        if ordinary_updates:

            ordinary_response = (

                client

                .table("tasks")

                .update(ordinary_updates)

                .eq("id", str(task_id))

                .execute()

            )



            if not ordinary_response.data:

                raise HTTPException(

                    status_code=404,

                    detail="Task not found"

                )



        try:

            sync_response = (

                client

                .rpc(

                    "update_task_reminder_schedule",

                    {

                        "p_task_id": str(task_id),

                        "p_reminder_time": effective_time,

                        "p_reminder_date": effective_date

                    }

                )

                .execute()

            )



            updated_response = (

                client

                .table("tasks")

                .select("*")

                .eq("id", str(task_id))

                .single()

                .execute()

            )



            return {

                "message": "Task and reminder schedule updated successfully",

                "task": updated_response.data,

                "reminders_updated": sync_response.data

            }



        except HTTPException:

            raise



        except Exception as error:

            print("REMINDER SYNCHRONIZATION ERROR:", repr(error))

            raise HTTPException(

                status_code=500,

                detail=(

                    "The task could not fully synchronize its reminder "

                    "schedule. Please reload and check the task."

                )

            )



    if ordinary_updates:

        response = (

            client

            .table("tasks")

            .update(ordinary_updates)

            .eq("id", str(task_id))

            .execute()

        )



        if not response.data:

            raise HTTPException(

                status_code=404,

                detail="Task not found"

            )



        return {

            "message": "Task updated successfully",

            "task": response.data[0]

        }



    return {

        "message": "Task updated successfully",

        "task": existing_task

    }





# ============================================================

# UPDATE TASK RECURRENCE

# ============================================================



@app.put("/tasks/{task_id}/recurrence")

def update_task_recurrence(

    task_id: UUID,

    task: TaskRecurrenceUpdate,

    user=Depends(get_current_user)

):

    client = user["client"]



    if not task.title or not task.title.strip():

        raise HTTPException(

            status_code=400,

            detail="Task title cannot be empty."

        )



    user_timezone = get_user_timezone(user)

    today = datetime.now(user_timezone).date()



    if task.is_recurring:



        if task.starts_on is None:

            raise HTTPException(

                status_code=400,

                detail="A recurrence start date is required."

            )



        if task.ends_on and task.ends_on < task.starts_on:

            raise HTTPException(

                status_code=400,

                detail="End date cannot be earlier than start date."

            )



        if task.frequency not in ("daily", "weekly"):

            raise HTTPException(

                status_code=400,

                detail="Select a valid recurrence frequency."

            )



        if task.frequency == "weekly":

            if not task.weekdays:

                raise HTTPException(

                    status_code=400,

                    detail="Select at least one weekday for a weekly task."

                )



            if (

                len(task.weekdays) != len(set(task.weekdays))

                or any(day < 1 or day > 7 for day in task.weekdays)

            ):

                raise HTTPException(

                    status_code=400,

                    detail="Weekdays must be unique ISO values from 1 to 7."

                )



        if task.reminder_date is not None:

            raise HTTPException(

                status_code=400,

                detail="Recurring tasks use their recurrence start date, not a separate reminder date."

            )



    else:

        if (task.reminder_date is None) != (task.reminder_time is None):

            raise HTTPException(

                status_code=400,

                detail="Reminder Date and Reminder Time must both be supplied or both be empty."

            )



        if task.reminder_date and task.reminder_date < today:

            raise HTTPException(

                status_code=400,

                detail="Reminder Date cannot be in the past."

            )



    try:

        response = (

            client

            .rpc(

                "update_task_recurrence",

                {

                    "p_task_id": str(task_id),

                    "p_title": task.title.strip(),

                    "p_description": task.description,

                    "p_priority": task.priority,

                    "p_is_recurring": task.is_recurring,

                    "p_frequency": task.frequency,

                    "p_weekdays": (

                        task.weekdays

                        if task.is_recurring and task.frequency == "weekly"

                        else []

                    ),

                    "p_starts_on": (

                        task.starts_on.isoformat()

                        if task.is_recurring and task.starts_on

                        else None

                    ),

                    "p_ends_on": (

                        task.ends_on.isoformat()

                        if task.is_recurring and task.ends_on

                        else None

                    ),

                    "p_reminder_time": (

                        task.reminder_time.isoformat()

                        if task.reminder_time

                        else None

                    ),

                    "p_reminder_date": (

                        task.reminder_date.isoformat()

                        if task.reminder_date

                        else None

                    )

                }

            )

            .execute()

        )



        return {

            "message": "Task and recurrence settings updated successfully",

            **response.data

        }



    except Exception as error:

        print("TASK RECURRENCE UPDATE ERROR:", repr(error))

        raise HTTPException(

            status_code=400,

            detail=(

                "Could not update the task and its recurrence settings. "

                "Check the task settings and try again."

            )

        )





# ============================================================

# PAUSE TASK

# ============================================================



@app.patch("/tasks/{task_id}/pause")

def pause_task(

    task_id: UUID,

    user=Depends(get_current_user)

):

    response = (

        user["client"]

        .table("tasks")

        .update({"is_active": False})

        .eq("id", str(task_id))

        .execute()

    )



    if not response.data:

        raise HTTPException(

            status_code=404,

            detail="Task not found"

        )



    return {

        "message": "Task paused successfully",

        "task": response.data[0]

    }





# ============================================================

# RESUME TASK

# ============================================================



@app.patch("/tasks/{task_id}/resume")

def resume_task(

    task_id: UUID,

    user=Depends(get_current_user)

):

    response = (

        user["client"]

        .table("tasks")

        .update({"is_active": True})

        .eq("id", str(task_id))

        .is_("archived_at", "null")

        .execute()

    )



    if not response.data:

        raise HTTPException(

            status_code=404,

            detail="Task not found or already archived"

        )



    return {

        "message": "Task resumed successfully",

        "task": response.data[0]

    }





# ============================================================

# ARCHIVE TASK

# ============================================================



@app.patch("/tasks/{task_id}/archive")

def archive_task(

    task_id: UUID,

    user=Depends(get_current_user)

):

    client = user["client"]



    existing_response = (

        client

        .table("tasks")

        .select("is_active")

        .eq("id", str(task_id))

        .is_("archived_at", "null")

        .limit(1)

        .execute()

    )



    if not existing_response.data:

        raise HTTPException(

            status_code=404,

            detail="Task not found or already archived"

        )



    previous_active_state = existing_response.data[0]["is_active"]



    archived_at = datetime.now(

        get_user_timezone(user)

    ).isoformat()



    response = (

        client

        .table("tasks")

        .update({

            "was_active_before_archive": previous_active_state,

            "is_active": False,

            "archived_at": archived_at

        })

        .eq("id", str(task_id))

        .is_("archived_at", "null")

        .execute()

    )



    if not response.data:

        raise HTTPException(

            status_code=404,

            detail="Task not found or already archived"

        )



    return {

        "message": "Task archived successfully",

        "task": response.data[0]

    }





# ============================================================

# UNARCHIVE TASK

# ============================================================



@app.patch("/tasks/{task_id}/unarchive")

def unarchive_task(

    task_id: UUID,

    user=Depends(get_current_user)

):

    client = user["client"]



    existing_response = (

        client

        .table("tasks")

        .select("was_active_before_archive")

        .eq("id", str(task_id))

        .not_.is_("archived_at", "null")

        .limit(1)

        .execute()

    )



    if not existing_response.data:

        raise HTTPException(

            status_code=404,

            detail="Archived task not found"

        )



    saved_state = existing_response.data[0][

        "was_active_before_archive"

    ]



    restore_is_active = (

        True if saved_state is None else saved_state

    )



    response = (

        client

        .table("tasks")

        .update({

            "is_active": restore_is_active,

            "archived_at": None,

            "was_active_before_archive": None

        })

        .eq("id", str(task_id))

        .not_.is_("archived_at", "null")

        .execute()

    )



    if not response.data:

        raise HTTPException(

            status_code=404,

            detail="Archived task could not be restored"

        )



    return {

        "message": "Task restored successfully",

        "task": response.data[0]

    }





# ============================================================

# CREATE RECURRING TASK

# ============================================================



@app.post("/recurring-tasks")

def create_recurring_task(

    task: RecurringTaskCreate,

    user=Depends(get_current_user)

):

    if task.ends_on and task.ends_on < task.starts_on:

        raise HTTPException(

            status_code=400,

            detail="End date cannot be earlier than start date."

        )



    if task.frequency == "weekly":

        if not task.weekdays:

            raise HTTPException(

                status_code=400,

                detail="Select at least one weekday for a weekly task."

            )



        if (

            len(task.weekdays) != len(set(task.weekdays))

            or any(day < 1 or day > 7 for day in task.weekdays)

        ):

            raise HTTPException(

                status_code=400,

                detail="Weekdays must be unique ISO values from 1 to 7."

            )



    today = datetime.now(get_user_timezone(user)).date()



    response = (

        user["client"]

        .rpc(

            "create_recurring_task",

            {

                "p_title": task.title,

                "p_description": task.description,

                "p_priority": task.priority,

                "p_frequency": task.frequency,

                "p_weekdays": task.weekdays,

                "p_starts_on": task.starts_on.isoformat(),

                "p_ends_on": (

                    task.ends_on.isoformat()

                    if task.ends_on

                    else None

                ),

                "p_occurrence_date": today.isoformat(),

                "p_reminder_time": (

                    task.reminder_time.isoformat()

                    if task.reminder_time

                    else None

                )

            }

        )

        .execute()

    )



    return {

        "message": "Recurring task created successfully",

        **response.data

    }





# ============================================================

# GENERATE RECURRING OCCURRENCES

# ============================================================



@app.post("/recurring-tasks/generate")

def generate_recurring_occurrences(

    occurrence_date: date | None = None,

    user=Depends(get_current_user)

):

    target_date = occurrence_date or datetime.now(

        get_user_timezone(user)

    ).date()



    response = (

        user["client"]

        .rpc(

            "generate_recurring_occurrences",

            {

                "p_occurrence_date": target_date.isoformat()

            }

        )

        .execute()

    )



    return response.data





# ============================================================

# UPDATE OCCURRENCE REMINDER

# ============================================================



@app.patch("/occurrences/{occurrence_id}/reminder")

def update_occurrence_reminder(

    occurrence_id: UUID,

    reminder: OccurrenceReminderUpdate,

    user=Depends(get_current_user)

):

    user_timezone = get_user_timezone(user)



    occurrence_response = (

        user["client"]

        .table("task_occurrences")

        .select("id, task_id, occurrence_date")

        .eq("id", str(occurrence_id))

        .execute()

    )



    if not occurrence_response.data:

        raise HTTPException(

            status_code=404,

            detail="Occurrence not found"

        )



    occurrence = occurrence_response.data[0]



    if reminder.reminder_time is not None:

        local_datetime = datetime.combine(

            date.fromisoformat(occurrence["occurrence_date"]),

            reminder.reminder_time

        )



        aware_datetime = local_datetime.replace(

            tzinfo=user_timezone

        )



        reminder_at = aware_datetime.astimezone(

            timezone.utc

        ).isoformat()

    else:

        reminder_at = None



    response = (

        user["client"]

        .table("task_occurrences")

        .update({

            "reminder_at": reminder_at,

            "has_reminder_override": True,

            "reminder_sent_at": None,

            "reminder_attempts": 0,

            "reminder_next_attempt_at": None,

            "reminder_last_error": None,

            "reminder_failed_at": None,

            "reminder_claimed_at": None,

            "reminder_claim_token": None

        })

        .eq("id", str(occurrence_id))

        .execute()

    )



    if not response.data:

        raise HTTPException(

            status_code=404,

            detail="Occurrence not found or could not be updated"

        )



    return {

        "message": "Occurrence reminder updated successfully",

        "occurrence": response.data[0]

    }





# ============================================================

# GET TODAY'S TASKS

# ============================================================



@app.get("/today")

def get_today_tasks(user=Depends(get_current_user)):

    user_timezone = get_user_timezone(user)

    today = datetime.now(user_timezone).date()



    try:

        user["client"].rpc(

            "generate_recurring_occurrences",

            {

                "p_occurrence_date": today.isoformat()

            }

        ).execute()



    except Exception as error:

        print("RECURRING GENERATION ERROR:", repr(error))

        raise HTTPException(

            status_code=500,

            detail="Could not prepare today's recurring tasks."

        )



    response = (

        user["client"]

        .table("task_occurrences")

        .select(

            """

            id,

            occurrence_date,

            started_at,

            is_completed,

            completed_at,

            reminder_at,

            has_reminder_override,

            task:tasks!inner(

                id,

                title,

                description,

                priority,

                is_active,

                archived_at,

                reminder_time,

                reminder_date

            )

            """

        )

        .eq("occurrence_date", today.isoformat())

        .eq("task.is_active", True)

        .is_("task.archived_at", "null")

        .execute()

    )



    tasks = sorted(

        response.data,

        key=lambda item: (

            (item.get("task") or {}).get("priority") != "high"

        )

    )



    return {

        "date": today.isoformat(),

        "message": "Today's tasks retrieved successfully",

        "tasks": tasks

    }





# ============================================================

# COMPLETED TASK HISTORY

# ============================================================



@app.get("/history")

def get_completed_task_history(

    range: Literal["today", "yesterday", "last_7_days", "custom"] = Query("today"),

    start_date: date | None = None,

    end_date: date | None = None,

    user=Depends(get_current_user)

):

    user_timezone = get_user_timezone(user)

    today = datetime.now(user_timezone).date()



    if range == "today":

        filter_start = today

        filter_end = today

    elif range == "yesterday":

        filter_start = today - timedelta(days=1)

        filter_end = today - timedelta(days=1)

    elif range == "last_7_days":

        filter_start = today - timedelta(days=6)

        filter_end = today

    elif range == "custom":

        if not start_date or not end_date:

            raise HTTPException(

                status_code=400,

                detail="Both start_date and end_date are required for a custom range."

            )

        if end_date < start_date:

            raise HTTPException(

                status_code=400,

                detail="End date cannot be earlier than start date."

            )

        filter_start = start_date

        filter_end = end_date

    else:

        filter_start = today

        filter_end = today



    try:

        response = (

            user["client"]

            .table("task_occurrences")

            .select(

                """

                id,

                occurrence_date,

                started_at,

                is_completed,

                completed_at,

                task:tasks(

                    id,

                    title,

                    description,

                    priority

                )

                """

            )

            .eq("is_completed", True)

            .gte("occurrence_date", filter_start.isoformat())

            .lte("occurrence_date", filter_end.isoformat())

            .order("completed_at", desc=True)

            .execute()

        )



        return {

            "range": range,

            "start_date": filter_start.isoformat(),

            "end_date": filter_end.isoformat(),

            "message": "Completed task history retrieved successfully",

            "history": response.data

        }



    except Exception as error:

        print("HISTORY RETRIEVAL ERROR:", repr(error))

        raise HTTPException(

            status_code=500,

            detail="Could not retrieve completed task history."

        )





# ============================================================

# WEEKLY REVIEW SUMMARY

# ============================================================



@app.get("/review/weekly")

def get_weekly_review(user=Depends(get_current_user)):

    user_timezone = get_user_timezone(user)

    today = datetime.now(user_timezone).date()

    week_start = today - timedelta(days=6)



    try:

        response = (

            user["client"]

            .table("task_occurrences")

            .select(

                """

                id,

                occurrence_date,

                is_completed,

                completed_at,

                task:tasks(

                    id,

                    title,

                    priority

                )

                """

            )

            .gte("occurrence_date", week_start.isoformat())

            .lte("occurrence_date", today.isoformat())

            .execute()

        )



        occurrences = response.data or []

        total_tasks = len(occurrences)

        completed_occurrences = [occ for occ in occurrences if occ.get("is_completed")]

        completed_count = len(completed_occurrences)

        completion_rate = round((completed_count / total_tasks * 100)) if total_tasks > 0 else 0



        high_priority_completed = sum(

            1 for occ in completed_occurrences

            if (occ.get("task") or {}).get("priority") == "high"

        )



        daily_breakdown = {}

        curr = week_start

        while curr <= today:

            d_str = curr.isoformat()

            daily_breakdown[d_str] = {

                "date": d_str,

                "total": 0,

                "completed": 0

            }

            curr += timedelta(days=1)



        for occ in occurrences:

            d_str = occ.get("occurrence_date")

            if d_str in daily_breakdown:

                daily_breakdown[d_str]["total"] += 1

                if occ.get("is_completed"):

                    daily_breakdown[d_str]["completed"] += 1



        return {

            "start_date": week_start.isoformat(),

            "end_date": today.isoformat(),

            "total_tasks": total_tasks,

            "completed_tasks": completed_count,

            "completion_rate": completion_rate,

            "high_priority_completed": high_priority_completed,

            "daily_breakdown": list(daily_breakdown.values()),

            "message": "Weekly review summary retrieved successfully"

        }



    except Exception as error:

        print("WEEKLY REVIEW ERROR:", repr(error))

        raise HTTPException(

            status_code=500,

            detail="Could not generate weekly review summary."

        )





# ============================================================

# START TASK OCCURRENCE

# ============================================================



@app.patch("/occurrences/{occurrence_id}/start")

def start_task_occurrence(

    occurrence_id: UUID,

    user=Depends(get_current_user)

):

    client = user["client"]



    existing_response = (

        client

        .table("task_occurrences")

        .select("id, task_id, started_at, is_completed")

        .eq("id", str(occurrence_id))

        .maybe_single()

        .execute()

    )



    occurrence = existing_response.data



    if not occurrence:

        raise HTTPException(

            status_code=404,

            detail="Occurrence not found"

        )



    if occurrence["is_completed"]:

        raise HTTPException(

            status_code=409,

            detail="Completed tasks cannot be started. Undo completion first."

        )



    if occurrence.get("started_at"):

        return {

            "message": "Task is already in progress",

            "occurrence": occurrence

        }



    started_at = datetime.now(

        get_user_timezone(user)

    ).isoformat()



    response = (

        client

        .table("task_occurrences")

        .update({

            "started_at": started_at,

            "reminder_next_at": None,

            "reminder_next_attempt_at": None,

            "reminder_claimed_at": None,

            "reminder_claim_token": None,

            "reminder_claimed_for": None

        })

        .eq("id", str(occurrence_id))

        .is_("started_at", "null")

        .eq("is_completed", False)

        .execute()

    )



    if response.data:

        return {

            "message": "Task started successfully",

            "occurrence": response.data[0]

        }



    latest_response = (

        client

        .table("task_occurrences")

        .select("id, task_id, started_at, is_completed")

        .eq("id", str(occurrence_id))

        .maybe_single()

        .execute()

    )



    latest = latest_response.data



    if not latest:

        raise HTTPException(

            status_code=404,

            detail="Occurrence not found"

        )



    if latest["is_completed"]:

        raise HTTPException(

            status_code=409,

            detail="Completed tasks cannot be started. Undo completion first."

        )



    if latest.get("started_at"):

        return {

            "message": "Task is already in progress",

            "occurrence": latest

        }



    raise HTTPException(

        status_code=409,

        detail="Task could not be started. Please try again."

    )





# ============================================================

# COMPLETE TASK

# ============================================================



@app.patch("/occurrences/{occurrence_id}/complete")

def complete_task(

    occurrence_id: UUID,

    user=Depends(get_current_user)

):

    client = user["client"]



    existing_response = (

        client

        .table("task_occurrences")

        .select("id, task_id, started_at, is_completed")

        .eq("id", str(occurrence_id))

        .maybe_single()

        .execute()

    )



    occurrence = existing_response.data



    if not occurrence:

        raise HTTPException(

            status_code=404,

            detail="Occurrence not found"

        )



    if occurrence["is_completed"]:

        return {

            "message": "Task was already completed",

            "occurrence": occurrence

        }



    completed_at = datetime.now(

        get_user_timezone(user)

    ).isoformat()



    started_at = occurrence.get("started_at") or completed_at



    response = (

        client

        .table("task_occurrences")

        .update({

            "started_at": started_at,

            "is_completed": True,

            "completed_at": completed_at

        })

        .eq("id", str(occurrence_id))

        .eq("is_completed", False)

        .execute()

    )



    if response.data:

        return {

            "message": "Task marked as completed",

            "occurrence": response.data[0]

        }



    latest_response = (

        client

        .table("task_occurrences")

        .select("*")

        .eq("id", str(occurrence_id))

        .maybe_single()

        .execute()

    )



    latest = latest_response.data



    if not latest:

        raise HTTPException(

            status_code=404,

            detail="Occurrence not found"

        )



    if latest["is_completed"]:

        return {

            "message": "Task was already completed",

            "occurrence": latest

        }



    raise HTTPException(

        status_code=409,

        detail="Task could not be completed. Please try again."

    )





# ============================================================

# UNDO COMPLETION

# ============================================================



@app.patch("/occurrences/{occurrence_id}/incomplete")

def undo_completion(

    occurrence_id: UUID,

    user=Depends(get_current_user)

):

    client = user["client"]



    occurrence_response = (

        client

        .table("task_occurrences")

        .select("id, task_id, is_completed")

        .eq("id", str(occurrence_id))

        .maybe_single()

        .execute()

    )



    occurrence = occurrence_response.data



    if not occurrence:

        raise HTTPException(

            status_code=404,

            detail="Occurrence not found"

        )



    if not occurrence["is_completed"]:

        raise HTTPException(

            status_code=400,

            detail="This task is already incomplete."

        )



    response = (

        client

        .table("task_occurrences")

        .update({

            "is_completed": False,

            "completed_at": None

        })

        .eq("id", str(occurrence_id))

        .eq("is_completed", True)

        .execute()

    )



    if not response.data:

        raise HTTPException(

            status_code=409,

            detail="Task status changed or could not be updated."

        )



    return {

        "message": "Task completion successfully undone",

        "occurrence": response.data[0]

    }





# ============================================================

# ROLLOVER TASKS

# ============================================================



@app.post("/rollover")

def rollover_tasks(user=Depends(get_current_user)):

    today = datetime.now(get_user_timezone(user)).date()



    response = (

        user["client"]

        .rpc(

            "rollover_incomplete_tasks",

            {

                "p_occurrence_date": today.isoformat()

            }

        )

        .execute()

    )



    return response.data





# ============================================================

# DELETE TASK

# ============================================================



@app.delete("/tasks/{task_id}")

def delete_task(

    task_id: UUID,

    user=Depends(get_current_user)

):

    response = (

        user["client"]

        .table("tasks")

        .delete()

        .eq("id", str(task_id))

        .execute()

    )



    if not response.data:

        raise HTTPException(

            status_code=404,

            detail="Task not found"

        )



    return {

        "message": "Task deleted successfully",

        "task": response.data[0]

    }





# ============================================================

# TELEGRAM WEBHOOK

# ============================================================



@app.post("/telegram/webhook")

async def receive_telegram_update(request: Request):

    telegram_application = getattr(

        request.app.state,

        "telegram_application",

        None,

    )



    if telegram_application is None or not TELEGRAM_WEBHOOK_SECRET:

        raise HTTPException(

            status_code=503,

            detail="Telegram webhook is not configured.",

        )



    received_secret = request.headers.get(

        "X-Telegram-Bot-Api-Secret-Token",

        "",

    )



    if not secrets.compare_digest(

        received_secret,

        TELEGRAM_WEBHOOK_SECRET,

    ):

        raise HTTPException(

            status_code=403,

            detail="Invalid Telegram webhook secret.",

        )



    try:

        update_data = await request.json()

    except ValueError:

        raise HTTPException(

            status_code=400,

            detail="Invalid JSON payload.",

        )



    update = Update.de_json(

        update_data,

        telegram_application.bot,

    )



    try:

        await telegram_application.process_update(update)

    except Exception:

        logger.exception("Failed to process Telegram webhook update.")

        raise HTTPException(

            status_code=500,

            detail="Telegram update could not be processed.",

        )



    return {"ok": True}





# ============================================================

# TELEGRAM LINK

# ============================================================



@app.post("/telegram/link")

def create_telegram_link(user=Depends(get_current_user)):

    token, token_hash = generate_link_token()



    response = (

        user["client"]

        .rpc(

            "create_telegram_link_token",

            {"p_token_hash": token_hash}

        )

        .execute()

    )



    return {

        "message": "Telegram linking token generated",

        "telegram_link": (

            f"https://t.me/lmg_task_manager_bot?start={token}"

        ),

        "expires_at": response.data

    }





# ============================================================

# TELEGRAM TEST

# ============================================================



@app.post("/telegram/test")

async def test_telegram_message(

    user=Depends(get_current_user)

):

    chat_id = (

        user["client"]

        .table("profiles")

        .select("telegram_chat_id")

        .eq("id", user["user_id"])

        .single()

        .execute()

    )



    if not chat_id.data:

        raise HTTPException(

            status_code=404,

            detail="User profile not found"

        )



    telegram_chat_id = chat_id.data.get("telegram_chat_id")



    if not telegram_chat_id:

        raise HTTPException(

            status_code=400,

            detail="Telegram account is not linked"

        )



    result = await send_telegram_message(

        int(telegram_chat_id),

        "Your Telegram integration is working. "

        "You can now receive task reminders here."

    )



    return result
