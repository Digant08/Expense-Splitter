import { useState, useEffect } from "react";
import ExpenseSection from "./components/ExpenseSection";

const API_URL = "http://127.0.0.1:8000";

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("expense_splitter_user");
    return saved ? JSON.parse(saved) : null;
  });

  const [isSignup, setIsSignup] = useState(false);

  // Auth form state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Groups state
  const [groups, setGroups] = useState([]);
  const [groupName, setGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Selected Group Workspace state
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberError, setMemberError] = useState("");
  const [memberSuccess, setMemberSuccess] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  useEffect(() => {
    if (user) {
      fetchGroups(user.user_id);
    }
  }, [user]);

  useEffect(() => {
    if (selectedGroup) {
      fetchMembers(selectedGroup.id);
      setMemberError("");
      setMemberSuccess("");
    }
  }, [selectedGroup]);

  async function handleAuth(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const endpoint = isSignup ? "/auth/signup" : "/auth/login";
    const payload = isSignup ? { name, email, password } : { email, password };

    try {
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Authentication failed");

      localStorage.setItem("expense_splitter_user", JSON.stringify(data));
      setUser(data);
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Cannot reach backend. Make sure uvicorn is running on port 8000."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem("expense_splitter_user");
    setUser(null);
    setGroups([]);
    setSelectedGroup(null);
    setMembers([]);
  }

  async function fetchGroups(userId) {
    try {
      const res = await fetch(`${API_URL}/groups/${userId}`);
      const data = await res.json();
      if (res.ok) setGroups(data.groups || []);
    } catch (err) {
      console.error("Failed to fetch groups:", err);
    }
  }

  async function handleCreateGroup(e) {
    e.preventDefault();
    if (!groupName.trim()) return;
    setCreatingGroup(true);

    try {
      const res = await fetch(`${API_URL}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: groupName.trim(), created_by: user.user_id }),
      });
      const data = await res.json();
      if (res.ok) {
        setGroups((prev) => [...prev, data]);
        setGroupName("");
      }
    } catch (err) {
      console.error("Failed to create group:", err);
    } finally {
      setCreatingGroup(false);
    }
  }

  async function fetchMembers(groupId) {
    try {
      const res = await fetch(`${API_URL}/groups/${groupId}/members`);
      const data = await res.json();
      if (res.ok) setMembers(data.members || []);
    } catch (err) {
      console.error("Failed to fetch members:", err);
    }
  }

  async function handleAddMember(e) {
    e.preventDefault();
    if (!memberEmail.trim()) return;
    setMemberError("");
    setMemberSuccess("");
    setAddingMember(true);

    try {
      const res = await fetch(`${API_URL}/groups/${selectedGroup.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: memberEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not add member");

      setMembers((prev) => [...prev, data]);
      setMemberEmail("");
      setMemberSuccess(`Added ${data.name} to ${selectedGroup.name}`);
    } catch (err) {
      setMemberError(err.message);
    } finally {
      setAddingMember(false);
    }
  }

  // --- Logged Out View (Login / Signup) ---
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl">
          <h1 className="text-2xl font-bold text-emerald-400 mb-1">
            Expense Splitter
          </h1>
          <p className="text-slate-400 text-sm mb-6">
            {isSignup ? "Create your account" : "Sign in to your account"}
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {isSignup && (
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-4 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:outline-none focus:border-emerald-400"
              />
            )}
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-4 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:outline-none focus:border-emerald-400"
            />
            <input
              type="password"
              placeholder="Password (min 6 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full px-4 py-2.5 rounded-lg bg-slate-800 border border-slate-700 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold transition cursor-pointer"
            >
              {loading ? "Please wait..." : isSignup ? "Sign Up" : "Log In"}
            </button>
          </form>

          <button
            onClick={() => {
              setIsSignup(!isSignup);
              setError("");
            }}
            className="mt-4 w-full text-sm text-slate-400 hover:text-emerald-400 transition cursor-pointer"
          >
            {isSignup
              ? "Already have an account? Log in"
              : "Don't have an account? Sign up"}
          </button>
        </div>
      </div>
    );
  }

  // --- Group Workspace View (When a Group is Clicked) ---
  if (selectedGroup) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
        <div className="max-w-3xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSelectedGroup(null)}
                className="px-3 py-1.5 text-sm rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
              >
                ← Back
              </button>
              <div>
                <h1 className="text-2xl font-bold text-emerald-400">
                  {selectedGroup.name}
                </h1>
                <p className="text-xs text-slate-500 font-mono">
                  Group #{selectedGroup.id.slice(0, 8)}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="px-4 py-2 text-sm rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
            >
              Log out
            </button>
          </div>

          {/* Members Section */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Group Members</h2>
              <span className="text-xs text-slate-400">
                {members.length} {members.length === 1 ? "member" : "members"}
              </span>
            </div>

            {/* Member Pills */}
            <div className="flex flex-wrap gap-2 mb-5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-sm flex items-center gap-2"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-medium">{m.name}</span>
                  <span className="text-xs text-slate-400">({m.email})</span>
                </div>
              ))}
            </div>

            {/* Add Member Form */}
            <form onSubmit={handleAddMember} className="flex gap-3">
              <input
                type="email"
                placeholder="Add friend by their registered email..."
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                required
                className="flex-1 px-4 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={addingMember}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-semibold transition cursor-pointer"
              >
                {addingMember ? "Adding..." : "+ Add Member"}
              </button>
            </form>

            {memberError && (
              <p className="mt-3 text-sm text-red-400">{memberError}</p>
            )}
            {memberSuccess && (
              <p className="mt-3 text-sm text-emerald-400">{memberSuccess}</p>
            )}
          </div>

          <ExpenseSection
          groupId={selectedGroup.id}
          members={members}
          currentUser={user}
          />
        </div>
      </div>
    );
  }

  // --- Logged In Dashboard (Groups List) ---
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-emerald-400">
              Expense Splitter
            </h1>
            <p className="text-sm text-slate-400">
              Logged in as <span className="text-slate-200">{user.name}</span> ({user.email})
            </p>
          </div>
          <button
            onClick={handleLogout}
            className="px-4 py-2 text-sm rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
          >
            Log out
          </button>
        </div>

        {/* Create Group Form */}
        <form onSubmit={handleCreateGroup} className="flex gap-3 mb-8">
          <input
            type="text"
            placeholder="New group name (e.g., Rishikesh Trip, Wing Canteen)"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            className="flex-1 px-4 py-2.5 rounded-lg bg-slate-900 border border-slate-700 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={creatingGroup}
            className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold transition cursor-pointer"
          >
            {creatingGroup ? "Creating..." : "+ Create Group"}
          </button>
        </form>

        {/* Groups List */}
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Your Groups</h2>
          <span className="text-xs text-slate-500">{groups.length} total</span>
        </div>

        {groups.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-900/50 border border-dashed border-slate-800 text-center text-slate-500 text-sm">
            No groups yet. Create your first group above!
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => (
              <button
                key={g.id}
                onClick={() => setSelectedGroup(g)}
                className="w-full text-left p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 transition flex items-center justify-between cursor-pointer"
              >
                <span className="font-medium text-slate-100">{g.name}</span>
                <span className="text-xs text-slate-400">Open →</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}