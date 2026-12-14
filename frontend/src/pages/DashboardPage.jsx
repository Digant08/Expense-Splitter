import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import GroupCard from "../components/GroupCard";
import { useAuth } from "../context/AuthContext";

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [fetchError, setFetchError] = useState("");

  // Create group form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiRequest("/api/groups")
      .then((data) => {
        if (!cancelled) {
          setGroups(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingGroups(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreateGroup(event) {
    event.preventDefault();
    setCreateError("");
    setCreating(true);

    try {
      const newGroup = await apiRequest("/api/groups", {
        method: "POST",
        body: JSON.stringify({
          name,
          description: description || null,
        }),
      });
      // Prepend so the newly created group appears immediately at the top.
      setGroups((prev) => [newGroup, ...prev]);
      setName("");
      setDescription("");
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setCreating(false);
    }
  }

  function handleGroupUpdated(updatedGroup) {
    setGroups((prev) =>
      prev.map((group) => (group.id === updatedGroup.id ? updatedGroup : group))
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top navigation bar */}
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center shadow-sm">
              ₹
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">
                Hostel Splitwise
              </h1>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-sm font-medium text-slate-700">
              Hi, {user.name}
            </span>
            <button
              type="button"
              onClick={logout}
              className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 transition cursor-pointer"
            >
              Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Create Group Form */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-slate-900">
            Create a New Group
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Start a ledger for your room, mess table, trip, or club event.
          </p>

          {createError && (
            <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {createError}
            </div>
          )}

          <form
            onSubmit={handleCreateGroup}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='Group name (e.g., "Bhawan Mess")'
              className="sm:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional, e.g., Rishikesh Trip)"
              className="sm:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={creating}
              className="sm:col-span-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold px-4 py-2.5 text-sm transition shadow-sm cursor-pointer"
            >
              {creating ? "Saving..." : "Create"}
            </button>
          </form>
        </section>

        {/* User's Groups */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Your Groups
            </h2>
            <span className="text-xs text-slate-500">
              {groups.length} {groups.length === 1 ? "group" : "groups"}
            </span>
          </div>

          {loadingGroups ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Loading your groups...
            </div>
          ) : fetchError ? (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
              {fetchError}
            </div>
          ) : groups.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                No groups yet!
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Create one above (like &ldquo;Bhawan Mess&rdquo; or &ldquo;Rishikesh Trip&rdquo;) and add your friends by email.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  onGroupUpdated={handleGroupUpdated}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
