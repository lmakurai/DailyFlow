from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr
from supabase import create_client
import os
from dotenv import load_dotenv
from google.oauth2 import id_token
from google.auth.transport import requests

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")
GOOGLE_CLIENT_ID = os.getenv("VITE_GOOGLE_CLIENT_ID") or os.getenv("GOOGLE_CLIENT_ID")

# UNCOMMENTED: Initialize the router here so routes can use it
router = APIRouter(prefix="/auth", tags=["Auth"]) 

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class GoogleTokenPayload(BaseModel):
    token: str

# Keep your existing function
def authenticate_user(email: str, password: str):
    client = create_client(SUPABASE_URL, SUPABASE_KEY)
    try:
        # ... your existing login logic ...
        pass
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

# Google Auth Endpoint
@router.post("/google")
def google_auth(payload: GoogleTokenPayload):
    try:
        # Verify the Google ID token sent from the Vite frontend
        idinfo = id_token.verify_oauth2_token(
            payload.token, 
            requests.Request(), 
            GOOGLE_CLIENT_ID
        )

        email = idinfo['email']
        name = idinfo.get('name')
        
        # Initialize Supabase client
        supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
        
        # Check if user exists or sign them in/up via Supabase admin or sign_in_with_id_token
        # Alternatively, if Supabase handles Google OAuth directly, you can use Supabase's token exchange.
        # For a direct custom sign-in with Supabase, we can generate a session or sign-in token:
        
        # Let's create/sign-in a session using Supabase or return a custom token structure 
        # that your backend expects for protected endpoints.
        
        print(f"Successfully authenticated user via Google: {email} ({name})")

        # If your protected routes expect a Supabase session token or a custom token, 
        # make sure to return it under `access_token`:
        return {
            "access_token": payload.token, # Or your backend-generated JWT / Supabase session token
            "token_type": "bearer",
            "email": email,
            "name": name
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid Google token: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))