import { useState } from "react";
import { apiRequest } from "../api/client";

export default function GroupCard({ group, onGroupUpdated }) {
  const [memberEmail, setMemberEmail] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleAddMember(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setAdding(true);

    try {
      const updatedGroup = await apiRequest(`/api/groups/${group.id}/members`, {
        method: "POST",
        body: JSON.stringify({ email: memberEmail }),
      });
      onGroupUpdated(updatedGroup);
      setSuccess(`Added ${memberEmail.trim().toLowerCase()}!`);
      setMemberEmail("");
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{group.name}</h3>
            {group.description && (
              <p className="text-sm text-slate-500 mt-0.5">{group.description}</p>
            )}
          </div>
          <span className="shrink-0 inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
            {group.members.length}{" "}
            {group.members.length === 1 ? "member" : "members"}
          </span>
        </div>

        {/* Member badges */}
        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400 mb-2">
            Members
          </p>
          <div className="flex flex-wrap gap-2">
            {group.members.map((member) => (
              <span
                key={member.id}
                title={member.email}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
              >
                <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center font-bold">
                  {member.name.charAt(0).toUpperCase()}
                </span>
                {member.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Add member by email */}
      <form
        onSubmit={handleAddMember}
        className="pt-3 border-t border-slate-100 space-y-2"
      >
        <div className="flex gap-2">
          <input
            type="email"
            required
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
            placeholder="Friend's registered email"
            className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={adding}
            className="shrink-0 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white px-3.5 py-2 text-sm font-medium transition cursor-pointer"
          >
            {adding ? "Adding..." : "+ Add"}
          </button>
        </div>

        {error && <p className="text-xs text-rose-600">{error}</p>}
        {success && <p className="text-xs text-emerald-600">{success}</p>}
      </form>
    </div>
  );
}
