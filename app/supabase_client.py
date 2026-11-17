import os

from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")


def get_supabase_client(access_token: str | None = None):

    client = create_client(
        SUPABASE_URL,
        SUPABASE_KEY
    )

    if access_token:
        client.postgrest.auth(access_token)

    return client


def get_service_supabase_client():

    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    if not service_key:
        raise ValueError("Supabase service-role key is missing")

    return create_client(
        SUPABASE_URL,
        service_key
    )