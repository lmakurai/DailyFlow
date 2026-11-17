
import asyncio
import logging

from app.reminders import process_due_reminders


# Configure logging.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)


async def run_reminder_worker():
    logging.info("Reminder worker started.")

    while True:
        try:
            result = await process_due_reminders()

            logging.info(
                "Reminder cycle completed: "
                f"Claimed={result['claimed']}, "
                f"Sent={result['sent']}, "
                f"Failed={result['failed']}, "
                f"FailuresRecorded={result['failure_recorded']}, "
                f"ClaimsLost={result['claim_lost']}"
            )

        except Exception:
            logging.exception(
                "Reminder worker encountered an error."
            )

        logging.info("Next reminder check in 60 seconds.")

        await asyncio.sleep(60)


if __name__ == "__main__":
    try:
        asyncio.run(run_reminder_worker())

    except KeyboardInterrupt:
        logging.info("Reminder worker stopped.")
