
from datetime import datetime, timezone

from app.supabase_client import get_service_supabase_client
from app.telegram_bot import send_telegram_message


def get_due_reminders():
    supabase = get_service_supabase_client()

    current_time = datetime.now(timezone.utc).isoformat()

    response = (
        supabase
        .table("task_occurrences")
        .select(
            """
            id,
            task_id,
            occurrence_date,
            reminder_at,
            reminder_next_at,
            reminder_sent_at,
            snoozed_until,
            started_at,
            is_completed,
            task:tasks!inner(
                id,
                user_id,
                title,
                priority,
                is_active,
                archived_at
            )
            """
        )
        .lte("reminder_at", current_time)
        .is_("reminder_sent_at", "null")
        .is_("started_at", "null")
        .eq("is_completed", False)
        .or_(
            f"snoozed_until.is.null,"
            f"snoozed_until.lte.{current_time}"
        )
        .eq("task.is_active", True)
        .is_("task.archived_at", "null")
        .execute()
    )

    return response.data


def claim_due_reminders():
    supabase = get_service_supabase_client()

    response = (
        supabase
        .rpc("claim_due_reminders", {})
        .execute()
    )

    return response.data or []


def complete_reminder(
    occurrence_id: str,
    claim_token: str
):
    supabase = get_service_supabase_client()

    response = (
        supabase
        .rpc(
            "complete_reminder",
            {
                "p_occurrence_id": occurrence_id,
                "p_claim_token": claim_token
            }
        )
        .execute()
    )

    return response.data


def record_reminder_failure(
    occurrence_id: str,
    claim_token: str,
    error_message: str
):
    supabase = get_service_supabase_client()

    response = (
        supabase
        .rpc(
            "record_reminder_failure",
            {
                "p_occurrence_id": occurrence_id,
                "p_claim_token": claim_token,
                "p_error": error_message
            }
        )
        .execute()
    )

    return response.data


async def process_due_reminders():
    reminders = claim_due_reminders()

    sent_count = 0
    failed_count = 0
    failure_recorded_count = 0
    claim_lost_count = 0

    for reminder in reminders:
        occurrence_id = reminder["occurrence_id"]
        claim_token = reminder["claim_token"]
        chat_id = reminder["telegram_chat_id"]
        title = reminder["task_title"]
        priority = reminder["task_priority"]

        message = (
            "⏰ TASK REMINDER\n\n"
            f"Task: {title}\n"
            f"Priority: {priority.upper()}\n\n"
            "This task has not been started yet.\n"
            "Open your task manager and select Start Task "
            "to stop further reminders."
        )

        # Attempt Telegram delivery.
        try:
            await send_telegram_message(
                int(chat_id),
                message
            )

        except Exception as error:
            failed_count += 1

            print(
                f"Telegram delivery failed for "
                f"{occurrence_id}: {repr(error)}"
            )

            # Let Supabase handle the existing retry schedule.
            try:
                recorded = record_reminder_failure(
                    occurrence_id,
                    claim_token,
                    str(error)
                )

                if recorded:
                    failure_recorded_count += 1

                    print(
                        f"Failure recorded successfully "
                        f"for {occurrence_id}."
                    )

                else:
                    claim_lost_count += 1

                    print(
                        f"Could not record failure for "
                        f"{occurrence_id}. "
                        "Claim may have expired or been cancelled."
                    )

            except Exception as record_error:
                print(
                    f"Failed to record delivery failure for "
                    f"{occurrence_id}: {repr(record_error)}"
                )

            continue

        # Telegram delivery succeeded.
        try:
            completed = complete_reminder(
                occurrence_id,
                claim_token
            )

            if completed:
                sent_count += 1

                print(
                    f"Reminder delivered and next notification "
                    f"scheduled for occurrence {occurrence_id}."
                )

            else:
                claim_lost_count += 1

                print(
                    f"Telegram delivered, but database "
                    f"confirmation was rejected for {occurrence_id}. "
                    "The task may have been started or the claim invalidated."
                )

        except Exception as error:
            failed_count += 1

            print(
                f"Telegram delivered, but completion failed "
                f"for {occurrence_id}: {repr(error)}"
            )

    return {
        "claimed": len(reminders),
        "sent": sent_count,
        "failed": failed_count,
        "failure_recorded": failure_recorded_count,
        "claim_lost": claim_lost_count
    }
