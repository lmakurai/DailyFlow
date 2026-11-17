from telegram.ext import Application, CommandHandler

from app.telegram_bot import (
    TELEGRAM_BOT_TOKEN,
    start_command
)


def main():

    if not TELEGRAM_BOT_TOKEN:
        raise ValueError("Telegram bot token is missing")

    application = (
        Application.builder()
        .token(TELEGRAM_BOT_TOKEN)
        .build()
    )

    application.add_handler(
        CommandHandler("start", start_command)
    )

    print("Telegram bot is listening for messages...")

    application.run_polling()


if __name__ == "__main__":
    main()