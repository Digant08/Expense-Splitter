import { useState, useEffect } from "react";

const API_URL = "http://127.0.0.1:8000";

function formatRupees(paise) {
  return `₹${(paise / 100).toFixed(2)}`;
}

export default function ExpenseSection({ groupId, members, currentUser }) {
  const [expenses, setExpenses] = useState([]);
  const [loadingExpenses, setLoadingExpenses] = useState(true);

  // Quick-Add Natural Language state
  const [quickText, setQuickText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState("");
  const [parsedPreview, setParsedPreview] = useState(null);
  const [confirmingQuick, setConfirmingQuick] = useState(false);

  // Manual Add Expense form state
  const [description, setDescription] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [paidBy, setPaidBy] = useState(currentUser.user_id);
  const [splitType, setSplitType] = useState("EQUAL");

  // Split details state
  const [selectedIds, setSelectedIds] = useState([]);
  const [exactInputs, setExactInputs] = useState({});
  const [percentInputs, setPercentInputs] = useState({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchExpenses();
    setParsedPreview(null);
    setQuickText("");
    setParseError("");
  }, [groupId]);

  useEffect(() => {
    setSelectedIds(members.map((m) => m.id));
  }, [members]);

  async function fetchExpenses() {
    setLoadingExpenses(true);
    try {
      const res = await fetch(`${API_URL}/groups/${groupId}/expenses`);
      const data = await res.json();
      if (res.ok) setExpenses(data.expenses || []);
    } catch (err) {
      console.error("Failed to fetch expenses:", err);
    } finally {
      setLoadingExpenses(false);
    }
  }

  function getMemberName(userId) {
    const found = members.find((m) => m.id === userId);
    return found ? found.name : "Unknown";
  }

  function toggleParticipant(userId) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  // --- Quick-Add Handlers ---
  async function handleQuickParse(e) {
    e.preventDefault();
    if (!quickText.trim()) return;
    setParseError("");
    setParsedPreview(null);
    setParsing(true);

    try {
      const res = await fetch(`${API_URL}/groups/${groupId}/expenses/parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: quickText.trim(),
          current_user_id: currentUser.user_id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not parse expense");
      setParsedPreview(data);
    } catch (err) {
      setParseError(err.message);
    } finally {
      setParsing(false);
    }
  }

  async function handleConfirmQuickAdd() {
    if (!parsedPreview) return;
    setConfirmingQuick(true);
    setParseError("");

    try {
      const res = await fetch(`${API_URL}/groups/${groupId}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: parsedPreview.description,
          paid_by: parsedPreview.paid_by,
          total_amount_paise: parsedPreview.total_amount_paise,
          split_type: parsedPreview.split_type,
          participant_ids: parsedPreview.participant_ids || [],
          exact_splits: parsedPreview.exact_splits,
          percentage_splits: parsedPreview.percentage_splits,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not save expense");

      setExpenses((prev) => [data, ...prev]);
      setParsedPreview(null);
      setQuickText("");
    } catch (err) {
      setParseError(err.message);
    } finally {
      setConfirmingQuick(false);
    }
  }

  function handleLoadIntoForm() {
    if (!parsedPreview) return;
    setDescription(parsedPreview.description);
    setAmountRupees((parsedPreview.total_amount_paise / 100).toFixed(2));
    setPaidBy(parsedPreview.paid_by);
    setSplitType(parsedPreview.split_type);

    if (parsedPreview.split_type === "EQUAL") {
      setSelectedIds(parsedPreview.participant_ids || []);
    } else if (parsedPreview.split_type === "EXACT" && parsedPreview.exact_splits) {
      const mapped = {};
      for (const [uid, paise] of Object.entries(parsedPreview.exact_splits)) {
        mapped[uid] = (paise / 100).toFixed(2);
      }
      setExactInputs(mapped);
    } else if (parsedPreview.split_type === "PERCENTAGE" && parsedPreview.percentage_splits) {
      const mapped = {};
      for (const [uid, pct] of Object.entries(parsedPreview.percentage_splits)) {
        mapped[uid] = String(pct);
      }
      setPercentInputs(mapped);
    }

    setParsedPreview(null);
  }

  // --- Manual Form Calculations ---
  const parsedRupees = parseFloat(amountRupees);
  const totalPaise = !isNaN(parsedRupees) && parsedRupees > 0 ? Math.round(parsedRupees * 100) : 0;

  function getEqualPreview() {
    if (totalPaise <= 0 || selectedIds.length === 0) return [];
    const base = Math.floor(totalPaise / selectedIds.length);
    const rem = totalPaise % selectedIds.length;
    return selectedIds.map((uid, idx) => ({
      userId: uid,
      name: getMemberName(uid),
      paise: base + (idx < rem ? 1 : 0),
      absorbedExtra: idx < rem,
    }));
  }

  const exactSumPaise = members.reduce((sum, m) => {
    const val = parseFloat(exactInputs[m.id] || "0");
    return sum + (!isNaN(val) && val > 0 ? Math.round(val * 100) : 0);
  }, 0);

  const percentSum = members.reduce((sum, m) => {
    const val = parseFloat(percentInputs[m.id] || "0");
    return sum + (!isNaN(val) && val > 0 ? val : 0);
  }, 0);

  async function handleAddExpense(e) {
    e.preventDefault();
    setError("");

    if (!description.trim()) {
      setError("Please enter a description.");
      return;
    }
    if (totalPaise <= 0) {
      setError("Amount must be greater than ₹0.");
      return;
    }

    const payload = {
      description: description.trim(),
      paid_by: paidBy,
      total_amount_paise: totalPaise,
      split_type: splitType,
    };

    if (splitType === "EQUAL") {
      if (selectedIds.length === 0) {
        setError("Select at least one participant.");
        return;
      }
      payload.participant_ids = selectedIds;
    } else if (splitType === "EXACT") {
      const exactSplits = {};
      for (const m of members) {
        const val = parseFloat(exactInputs[m.id] || "0");
        const paise = !isNaN(val) && val > 0 ? Math.round(val * 100) : 0;
        if (paise > 0) exactSplits[m.id] = paise;
      }
      payload.exact_splits = exactSplits;
    } else if (splitType === "PERCENTAGE") {
      const pctSplits = {};
      for (const m of members) {
        const val = parseFloat(percentInputs[m.id] || "0");
        if (!isNaN(val) && val > 0) pctSplits[m.id] = val;
      }
      payload.percentage_splits = pctSplits;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/groups/${groupId}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not add expense");

      setExpenses((prev) => [data, ...prev]);
      setDescription("");
      setAmountRupees("");
      setExactInputs({});
      setPercentInputs({});
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const equalPreview = getEqualPreview();
  const hasRemainder = totalPaise > 0 && selectedIds.length > 0 && totalPaise % selectedIds.length !== 0;

  return (
    <div className="space-y-6">
      {/* --- Innovation 1: Natural Language Quick-Add Bar --- */}
      <div className="bg-gradient-to-br from-emerald-950/40 to-slate-900 border border-emerald-500/30 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-semibold text-emerald-400">
            Quick-Add Expense
          </h2>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            Smart Parser
          </span>
        </div>
        <p className="text-xs text-slate-400 mb-4">
          Type naturally — e.g.{" "}
          <span className="text-slate-300 italic">
            "I paid 540 for Maggi, split with testing2, testing2 had extra 60"
          </span>
        </p>

        <form onSubmit={handleQuickParse} className="flex gap-3">
          <input
            type="text"
            placeholder="Paid 600 for cab split with..."
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            className="flex-1 px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={parsing}
            className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-semibold transition cursor-pointer"
          >
            {parsing ? "Parsing..." : "Parse"}
          </button>
        </form>

        {parseError && (
          <p className="mt-3 text-sm text-red-400">{parseError}</p>
        )}

        {/* 1-Click Confirmation Preview Card */}
        {parsedPreview && (
          <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-emerald-500/40 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-100">
                    {parsedPreview.description}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/15 text-emerald-300">
                    {parsedPreview.split_type}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Paid by{" "}
                  <span className="text-slate-200">
                    {getMemberName(parsedPreview.paid_by)}
                  </span>
                </p>
              </div>
              <span className="text-lg font-bold text-emerald-400 font-mono">
                {formatRupees(parsedPreview.total_amount_paise)}
              </span>
            </div>

            {/* Per-person breakdown */}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300 pt-2 border-t border-slate-800">
              {parsedPreview.preview_splits.map((s) => (
                <span key={s.user_id}>
                  {getMemberName(s.user_id)}:{" "}
                  <span className="font-mono text-emerald-300">
                    {formatRupees(s.owed_amount_paise)}
                  </span>
                </span>
              ))}
            </div>

            {/* Parser explanation notes */}
            {parsedPreview.notes && parsedPreview.notes.length > 0 && (
              <p className="text-[11px] text-slate-400">
                {parsedPreview.notes.join(" ")}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleConfirmQuickAdd}
                disabled={confirmingQuick}
                className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition cursor-pointer"
              >
                {confirmingQuick ? "Saving..." : "✓ Confirm & Save"}
              </button>
              <button
                type="button"
                onClick={handleLoadIntoForm}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer"
              >
                Edit in Form
              </button>
              <button
                type="button"
                onClick={() => setParsedPreview(null)}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 text-xs transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* --- Manual Add Expense Card --- */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <h2 className="text-lg font-semibold mb-4">Add Expense Manually</h2>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleAddExpense} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="What was it for? (e.g., Dinner, Cab)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="sm:col-span-2 px-4 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-400"
            />
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-slate-400 text-sm">₹</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                required
                className="w-full pl-8 pr-4 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-400">Paid by:</span>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 focus:outline-none focus:border-emerald-400"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.id === currentUser.user_id ? "(You)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex rounded-lg bg-slate-950 p-1 border border-slate-800">
              {["EQUAL", "EXACT", "PERCENTAGE"].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setSplitType(type);
                    setError("");
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                    splitType === type
                      ? "bg-emerald-500 text-slate-950"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {type === "EQUAL" ? "Equal" : type === "EXACT" ? "Exact (₹)" : "Percent (%)"}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
            {splitType === "EQUAL" && (
              <div>
                <p className="text-xs text-slate-400 mb-3">
                  Select who shares this expense:
                </p>
                <div className="flex flex-wrap gap-2">
                  {members.map((m) => {
                    const checked = selectedIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleParticipant(m.id)}
                        className={`px-3 py-1.5 rounded-lg text-sm border transition cursor-pointer ${
                          checked
                            ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                            : "bg-slate-900 border-slate-800 text-slate-500"
                        }`}
                      >
                        {checked ? "✓ " : ""}
                        {m.name}
                      </button>
                    );
                  })}
                </div>

                {equalPreview.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-slate-800/80 text-xs text-slate-400 space-y-1">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {equalPreview.map((item) => (
                        <span key={item.userId}>
                          {item.name}:{" "}
                          <span className="text-slate-200 font-mono">
                            {formatRupees(item.paise)}
                          </span>
                          {hasRemainder && item.absorbedExtra && (
                            <span className="text-amber-400 ml-1">(+₹0.01 rem)</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {splitType === "EXACT" && (
              <div className="space-y-2.5">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-200">{m.name}</span>
                    <div className="relative w-32">
                      <span className="absolute left-3 top-1.5 text-slate-400 text-sm">₹</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={exactInputs[m.id] || ""}
                        onChange={(e) =>
                          setExactInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        className="w-full pl-7 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-right font-mono focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-800 flex justify-between text-xs">
                  <span className="text-slate-400">Allocated: {formatRupees(exactSumPaise)}</span>
                  <span
                    className={
                      totalPaise > 0 && exactSumPaise === totalPaise
                        ? "text-emerald-400 font-medium"
                        : "text-amber-400"
                    }
                  >
                    Remaining: {formatRupees(totalPaise - exactSumPaise)}
                  </span>
                </div>
              </div>
            )}

            {splitType === "PERCENTAGE" && (
              <div className="space-y-2.5">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-slate-200">{m.name}</span>
                    <div className="relative w-28">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        placeholder="0"
                        value={percentInputs[m.id] || ""}
                        onChange={(e) =>
                          setPercentInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        className="w-full pl-3 pr-7 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-right font-mono focus:outline-none focus:border-emerald-400"
                      />
                      <span className="absolute right-3 top-1.5 text-slate-400 text-sm">%</span>
                    </div>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-800 flex justify-between text-xs">
                  <span className="text-slate-400">Total Percentage:</span>
                  <span
                    className={
                      Math.abs(percentSum - 100) <= 0.01
                        ? "text-emerald-400 font-medium"
                        : "text-amber-400"
                    }
                  >
                    {percentSum.toFixed(1)}% / 100%
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
          >
            {submitting ? "Saving Expense..." : "+ Add Expense"}
          </button>
        </form>
      </div>

      {/* --- Expenses History List --- */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Expense History</h2>
          <span className="text-xs text-slate-500">{expenses.length} recorded</span>
        </div>

        {loadingExpenses ? (
          <p className="text-sm text-slate-500">Loading expenses...</p>
        ) : expenses.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 text-center text-slate-500 text-sm">
            No expenses yet. Try Quick-Add or the form above!
          </div>
        ) : (
          <div className="space-y-3">
            {expenses.map((exp) => (
              <div
                key={exp.id}
                className="p-4 rounded-xl bg-slate-900 border border-slate-800"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-100">{exp.description}</h3>
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-800 text-slate-400">
                        {exp.split_type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Paid by <span className="text-slate-200">{getMemberName(exp.paid_by)}</span>
                    </p>
                  </div>
                  <span className="text-lg font-bold text-emerald-400 font-mono">
                    {formatRupees(exp.total_amount_paise)}
                  </span>
                </div>

                {exp.splits && exp.splits.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                    {exp.splits.map((s) => (
                      <span key={s.user_id}>
                        {getMemberName(s.user_id)}:{" "}
                        <span className="text-slate-300 font-mono">
                          {formatRupees(s.owed_amount_paise)}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}