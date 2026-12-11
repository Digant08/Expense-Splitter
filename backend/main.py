import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError("Missing SUPABASE_URL or SUPABASE_KEY in backend/.env")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

app = FastAPI(title="Expense Splitter API")

# Allow React frontend (localhost:5173) to talk to FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Request Schemas ---
class SignupRequest(BaseModel):
    name: str
    email: str
    password: str

class LoginRequest(BaseModel):
    email: str
    password: str

class CreateGroupRequest(BaseModel):
    name: str
    created_by: str  # User UUID


# --- Routes ---
@app.get("/")
def health_check():
    return {"status": "ok", "message": "Expense Splitter API is running"}


@app.post("/auth/signup")
def signup(req: SignupRequest):
    try:
        # Create user in Supabase Auth (auto-confirmed so you don't wait for emails)
        auth_res = supabase.auth.admin.create_user({
            "email": req.email,
            "password": req.password,
            "email_confirm": True,
        })
        user_id = auth_res.user.id

        # Insert matching profile row into public.users
        supabase.table("users").insert({
            "id": user_id,
            "name": req.name,
            "email": req.email,
        }).execute()

        return {"user_id": user_id, "name": req.name, "email": req.email}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/auth/login")
def login(req: LoginRequest):
    try:
        auth_res = supabase.auth.sign_in_with_password({
            "email": req.email,
            "password": req.password,
        })
        user_id = auth_res.user.id

        # Fetch user's name from public.users
        profile = supabase.table("users").select("name, email").eq("id", user_id).single().execute()

        return {
            "user_id": user_id,
            "name": profile.data["name"],
            "email": profile.data["email"],
            "access_token": auth_res.session.access_token,
        }
    except Exception as e:
        raise HTTPException(status_code=401, detail="Invalid email or password")


@app.post("/groups")
def create_group(req: CreateGroupRequest):
    try:
        # 1. Create the group
        group_res = supabase.table("groups").insert({
            "name": req.name,
            "created_by": req.created_by,
        }).execute()
        group = group_res.data[0]

        # 2. Add the creator as the first member
        supabase.table("group_members").insert({
            "group_id": group["id"],
            "user_id": req.created_by,
        }).execute()

        return group
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/groups/{user_id}")
def get_user_groups(user_id: str):
    try:
        # Fetch all groups this user belongs to
        res = (
            supabase.table("group_members")
            .select("groups(id, name, created_by, created_at)")
            .eq("user_id", user_id)
            .execute()
        )
        groups = [row["groups"] for row in res.data if row.get("groups")]
        return {"groups": groups}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))