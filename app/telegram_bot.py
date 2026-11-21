
import os
import logging
import hashlib

from dotenv import load_dotenv
from telegram import (
    Bot,
    Update,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
)
from telegram.ext import (
    Application,
    CommandHandler,
    ContextTypes,
)

from app.supabase_client import get_service_supabase_client


load_dotenv()

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")

DAYFLOW_PWA_URL = "https://dailyflowtm.vercel.app/"

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)

logger = logging.getLogger(__name__)


# --------------------------------------------------
# TELEGRAM BOT INFORMATION
# --------------------------------------------------

async def get_bot_info():

    if not TELEGRAM_BOT_TOKEN:
        raise ValueError("Telegram bot token is missing")

    async with Bot(token=TELEGRAM_BOT_TOKEN) as bot:
        bot_info = await bot.get_me()

        return {
            "id": bot_info.id,
            "username": bot_info.username,
            "first_name": bot_info.first_name,
        }


# --------------------------------------------------
# SEND TELEGRAM MESSAGE
# --------------------------------------------------

async def send_telegram_message(
    chat_id: int,
    message: str,
    include_app_button: bool = False,
):

    if not TELEGRAM_BOT_TOKEN:
        raise ValueError("Telegram bot token is missing")

    reply_markup = None

    if include_app_button:
        keyboard = [
            [
                InlineKeyboardButton(
                    text="Open Dailyflow",
                    url=DAYFLOW_PWA_URL,
                )
            ]
        ]

        reply_markup = InlineKeyboardMarkup(keyboard)

    async with Bot(token=TELEGRAM_BOT_TOKEN) as bot:
        await bot.send_message(
            chat_id=chat_id,
            text=message,
            reply_markup=reply_markup,
        )

        return {
            "message": "Telegram message sent successfully"
        }


# --------------------------------------------------
# START COMMAND / ACCOUNT LINKING
# --------------------------------------------------

async def start_command(
    update: Update,
    context: ContextTypes.DEFAULT_TYPE,
):

    message = update.effective_message
    chat = update.effective_chat

    if not message or not chat:
        return

    # User opened the bot without a linking token.
    if not context.args:

        await message.reply_text(
            "Welcome to LMG Daily Task Manager.\n\n"
            "To connect your account:\n"
            "1. Open your Dailyflow account.\n"
            "2. Generate a Telegram linking link.\n"
            "3. Open that link to connect your account.\n\n"
            "Once connected, you can receive task reminders here."
        )

        return

    token = context.args[0]

    # Hash the received token.
    token_hash = hashlib.sha256(
        token.encode()
    ).hexdigest()

    # Telegram chat IDs are integers.
    chat_id = chat.id

    try:

        supabase = get_service_supabase_client()

        response = (
            supabase.rpc(
                "complete_telegram_link",
                {
                    "p_token_hash": token_hash,
                    "p_chat_id": str(chat_id),
                },
            )
            .execute()
        )

        # Confirm that the database actually completed the linking.
        result = response.data

        if (
            not isinstance(result, dict)
            or result.get("message")
            != "Telegram account linked successfully"
        ):
            raise RuntimeError(
                "Database did not confirm Telegram account linking"
            )

        logger.info(
            "Telegram account linked successfully for chat ID %s",
            chat_id,
        )

        await message.reply_text(
            "Your Telegram account has been linked successfully.\n\n"
            "You can now receive your Dailyflow task reminders here."
        )

    except Exception as error:

        logger.exception(
            "Telegram account linking failed: %s",
            error,
        )

        await message.reply_text(
            "We couldn't link your account.\n\n"
            "Your linking code may have expired or already been used.\n"
            "Please generate a new Telegram linking link from Dailyflow "
            "and try again."
        )


# --------------------------------------------------
# START BOT LISTENER
# --------------------------------------------------

def main():

    if not TELEGRAM_BOT_TOKEN:
        raise RuntimeError(
            "TELEGRAM_BOT_TOKEN is missing from environment variables"
        )

    application = (
        Application.builder()
        .token(TELEGRAM_BOT_TOKEN)
        .build()
    )

    # Register the /start command.
    application.add_handler(
        CommandHandler("start", start_command)
    )

    logger.info("Starting Dailyflow Telegram bot listener...")

    # Continuously receive Telegram updates.
    application.run_polling()


if __name__ == "__main__":
    main()
