import secrets
import hashlib
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import HTTPException


def generate_link_token():
    token = secrets.token_urlsafe(32)

    token_hash = hashlib.sha256(
        token.encode()
    ).hexdigest()

    return token, token_hash