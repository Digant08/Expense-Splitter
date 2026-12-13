import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client
from nlp_parser import parse_quick_expense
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

class AddMemberRequest(BaseModel):
    email: str
class CreateExpenseRequest(BaseModel):
    description: str
    paid_by: str
    total_amount_paise: int
    split_type: str  # "EQUAL", "EXACT", or "PERCENTAGE"
    participant_ids: list[str] = []
    exact_splits: dict[str, int] | None = None
    percentage_splits: dict[str, float] | None = None
class QuickParseRequest(BaseModel):
    text: str
    current_user_id: str

def compute_splits(req: CreateExpenseRequest) -> list[dict]:
    total = req.total_amount_paise
    if total <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than 0.")

    split_type = req.split_type.upper()

    if split_type == "EQUAL":
        # Deduplicate while preserving order
        participants = list(dict.fromkeys(req.participant_ids))
        if not participants:
            raise HTTPException(status_code=400, detail="Select at least one participant.")

        base = total // len(participants)
        rem = total % len(participants)
        return [
            {"user_id": uid, "owed_amount_paise": base + (1 if i < rem else 0)}
            for i, uid in enumerate(participants)
        ]

    elif split_type == "EXACT":
        if not req.exact_splits:
            raise HTTPException(status_code=400, detail="Exact splits are required.")
        if any(amt < 0 for amt in req.exact_splits.values()):
            raise HTTPException(status_code=400, detail="Split amounts cannot be negative.")
        if sum(req.exact_splits.values()) != total:
            raise HTTPException(
                status_code=400,
                detail="Exact splits must add up to the total expense amount."
            )
        return [
            {"user_id": uid, "owed_amount_paise": amt}
            for uid, amt in req.exact_splits.items()
            if amt > 0
        ]

    elif split_type == "PERCENTAGE":
        if not req.percentage_splits:
            raise HTTPException(status_code=400, detail="Percentage splits are required.")
        if any(pct < 0 for pct in req.percentage_splits.values()):
            raise HTTPException(status_code=400, detail="Percentages cannot be negative.")
        if abs(sum(req.percentage_splits.values()) - 100.0) > 0.01:
            raise HTTPException(status_code=400, detail="Percentages must add up to 100%.")

        # Largest Remainder Method so integer paise always sum exactly to total
        raw = []
        for uid, pct in req.percentage_splits.items():
            exact_val = total * (pct / 100.0)
            floor_val = int(exact_val)
            raw.append([uid, floor_val, exact_val - floor_val])

        leftover = total - sum(item[1] for item in raw)
        raw.sort(key=lambda x: x[2], reverse=True)
        for i in range(leftover):
            raw[i][1] += 1

        return [
            {"user_id": uid, "owed_amount_paise": amt}
            for uid, amt, _ in raw
            if amt > 0
        ]

    else:
        raise HTTPException(status_code=400, detail="split_type must be EQUAL, EXACT, or PERCENTAGE.")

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
        # Use a fresh client so sign_in_with_password never overwrites
        # our global admin (service_role) client
        auth_client = create_client(SUPABASE_URL, SUPABASE_KEY)
        auth_res = auth_client.auth.sign_in_with_password({
            "email": req.email.strip().lower(),
            "password": req.password,
        })
        user_id = auth_res.user.id

        # Fetch profile using the untouched global admin client
        profile = (
            supabase.table("users")
            .select("name, email")
            .eq("id", user_id)
            .single()
            .execute()
        )

        return {
            "user_id": user_id,
            "name": profile.data["name"],
            "email": profile.data["email"],
            "access_token": auth_res.session.access_token,
        }
    except Exception as e:
        print("LOGIN ERROR:", repr(e))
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

@app.post("/groups/{group_id}/members")
def add_group_member(group_id: str, req: AddMemberRequest):
    try:
        # 1. Find the user by email
        user_res = (
            supabase.table("users")
            .select("id, name, email")
            .eq("email", req.email.strip().lower())
            .execute()
        )
        if not user_res.data:
            raise HTTPException(
                status_code=404,
                detail="No user found with that email. Ask them to sign up first."
            )

        member = user_res.data[0]

        # 2. Check if they are already in the group
        existing = (
            supabase.table("group_members")
            .select("user_id")
            .eq("group_id", group_id)
            .eq("user_id", member["id"])
            .execute()
        )
        if existing.data:
            raise HTTPException(status_code=400, detail="User is already in this group.")

        # 3. Add them to group_members
        supabase.table("group_members").insert({
            "group_id": group_id,
            "user_id": member["id"],
        }).execute()

        return member
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/groups/{group_id}/members")
def get_group_members(group_id: str):
    try:
        res = (
            supabase.table("group_members")
            .select("users(id, name, email, upi_id)")
            .eq("group_id", group_id)
            .execute()
        )
        members = [row["users"] for row in res.data if row.get("users")]
        return {"members": members}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/groups/{group_id}/expenses")
def create_expense(group_id: str, req: CreateExpenseRequest):
    try:
        computed_splits = compute_splits(req)

        # 1. Insert the expense record
        exp_res = supabase.table("expenses").insert({
            "group_id": group_id,
            "paid_by": req.paid_by,
            "description": req.description.strip(),
            "total_amount_paise": req.total_amount_paise,
            "split_type": req.split_type.upper(),
            "is_settlement": False,
        }).execute()
        expense = exp_res.data[0]

        # 2. Insert all split rows linked to this expense
        split_rows = [
            {
                "expense_id": expense["id"],
                "user_id": s["user_id"],
                "owed_amount_paise": s["owed_amount_paise"],
            }
            for s in computed_splits
        ]
        supabase.table("splits").insert(split_rows).execute()

        expense["splits"] = computed_splits
        return expense
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/groups/{group_id}/expenses")
def get_group_expenses(group_id: str):
    try:
        res = (
            supabase.table("expenses")
            .select(
                "id, description, total_amount_paise, split_type, is_settlement, created_at, paid_by, splits(user_id, owed_amount_paise)"
            )
            .eq("group_id", group_id)
            .order("created_at", desc=True)
            .execute()
        )
        return {"expenses": res.data or []}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@app.post("/groups/{group_id}/expenses/parse")
def parse_expense_text(group_id: str, req: QuickParseRequest):
    try:
        res = (
            supabase.table("group_members")
            .select("users(id, name, email)")
            .eq("group_id", group_id)
            .execute()
        )
        members = [row["users"] for row in res.data if row.get("users")]
        if not members:
            raise HTTPException(status_code=400, detail="No members found in this group.")

        return parse_quick_expense(req.text, members, req.current_user_id)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))