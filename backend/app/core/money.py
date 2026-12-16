"""Integer-paise money arithmetic, largest-remainder splits, and heap simplification."""

import heapq
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from urllib.parse import urlencode


@dataclass(frozen=True, slots=True)
class SettlementPayment:
    """Directed settlement transfer from debtor to creditor in integer paise."""

    from_user_id: str
    to_user_id: str
    amount_paise: int


def format_inr(paise: int) -> str:
    """Format integer paise using Indian digit grouping (e.g. ₹1,23,456.50)."""
    sign = "-" if paise < 0 else ""
    abs_paise = abs(paise)
    whole = abs_paise // 100
    rem = abs_paise % 100
    digits = str(whole)
    if len(digits) > 3:
        tail = digits[-3:]
        head = digits[:-3]
        groups: list[str] = []
        while head:
            groups.append(head[-2:])
            head = head[:-2]
        grouped = ",".join(reversed(groups)) + "," + tail
    else:
        grouped = digits
    return f"{sign}₹{grouped}.{rem:02d}"


def distribute_by_weights(
    total_paise: int,
    weights: list[tuple[str, int]],
) -> dict[str, int]:
    """Distribute integer paise proportionally using the largest-remainder method.

    Guarantees sum(result.values()) == total_paise and positive shares for positive
    weights.
    """
    if total_paise <= 0:
        raise ValueError("total_paise must be greater than 0")
    positive = [(uid, w) for uid, w in weights if w > 0]
    if not positive:
        raise ValueError("At least one positive weight is required")

    weight_sum = sum(w for _, w in positive)
    allocations: list[tuple[str, int, int, int]] = []
    for idx, (uid, weight) in enumerate(positive):
        numerator = total_paise * weight
        base = numerator // weight_sum
        remainder = numerator % weight_sum
        allocations.append((uid, base, remainder, idx))

    leftover = total_paise - sum(base for _, base, _, _ in allocations)
    ranked = sorted(allocations, key=lambda item: (-item[2], item[3]))
    extras: set[str] = {uid for uid, _, _, _ in ranked[:leftover]}

    return {uid: base + (1 if uid in extras else 0) for uid, base, _, _ in allocations}


def split_equal(total_paise: int, member_ids: list[str]) -> dict[str, int]:
    """Split an expense evenly across unique members using largest remainder."""
    if not member_ids:
        raise ValueError("member_ids must not be empty")
    if len(set(member_ids)) != len(member_ids):
        raise ValueError("member_ids must be unique")
    return distribute_by_weights(total_paise, [(uid, 1) for uid in member_ids])


def split_percentage(
    total_paise: int,
    basis_points_by_user: dict[str, int],
) -> dict[str, int]:
    """Split by exact basis points (100.00% == 10_000 bp) with largest remainder."""
    if sum(basis_points_by_user.values()) != 10_000:
        raise ValueError("Percentages must sum to exactly 100.00% (10000 basis points)")
    if any(bp < 0 for bp in basis_points_by_user.values()):
        raise ValueError("Percentages must be non-negative")
    return distribute_by_weights(total_paise, list(basis_points_by_user.items()))


def split_shares(
    total_paise: int,
    shares_by_user: dict[str, int],
) -> dict[str, int]:
    """Split proportionally by integer shares using largest remainder."""
    if any(s < 0 for s in shares_by_user.values()):
        raise ValueError("Shares must be non-negative")
    return distribute_by_weights(total_paise, list(shares_by_user.items()))


def validate_exact_amounts(
    total_paise: int,
    amounts_by_user: dict[str, int],
) -> dict[str, int]:
    """Verify exact amounts are strictly positive and sum to total_paise."""
    if total_paise <= 0:
        raise ValueError("total_paise must be greater than 0")
    if not amounts_by_user:
        raise ValueError("amounts_by_user must not be empty")
    if any(amt <= 0 for amt in amounts_by_user.values()):
        raise ValueError("Each exact amount must be greater than 0")
    if sum(amounts_by_user.values()) != total_paise:
        raise ValueError("Exact amounts must sum to total_paise")
    return dict(amounts_by_user)


def compute_net_balances(
    member_ids: Iterable[str],
    expenses: Iterable[tuple[dict[str, int], dict[str, int]]],
    settlements: Iterable[SettlementPayment],
) -> dict[str, int]:
    """Calculate net balance per member: paid - owed + settled_out - settled_in."""
    balances: dict[str, int] = {uid: 0 for uid in member_ids}

    for payers, splits in expenses:
        if sum(payers.values()) != sum(splits.values()):
            raise ValueError("Expense payer total must equal split total")
        for uid, amt in payers.items():
            balances[uid] = balances.get(uid, 0) + amt
        for uid, amt in splits.items():
            balances[uid] = balances.get(uid, 0) - amt

    for tx in settlements:
        if tx.amount_paise <= 0:
            raise ValueError("Settlement amount must be greater than 0")
        balances[tx.from_user_id] = balances.get(tx.from_user_id, 0) + tx.amount_paise
        balances[tx.to_user_id] = balances.get(tx.to_user_id, 0) - tx.amount_paise

    return balances


def simplify_debts(balances: dict[str, int]) -> list[SettlementPayment]:
    """Match largest creditor with largest debtor via max-heaps (<= n - 1 payments)."""
    if sum(balances.values()) != 0:
        raise ValueError("Member balances must sum to 0 before simplifying debts")

    creditors_heap: list[tuple[int, str]] = []
    debtors_heap: list[tuple[int, str]] = []

    for uid, bal in balances.items():
        if bal > 0:
            heapq.heappush(creditors_heap, (-bal, uid))
        elif bal < 0:
            heapq.heappush(
                debtors_heap, (bal, uid)
            )  # bal is negative, so smallest is largest debt

    payments: list[SettlementPayment] = []

    while creditors_heap and debtors_heap:
        neg_cred, cred_id = heapq.heappop(creditors_heap)
        neg_debt, debt_id = heapq.heappop(debtors_heap)
        cred_amt = -neg_cred
        debt_amt = -neg_debt

        transfer = min(cred_amt, debt_amt)
        payments.append(
            SettlementPayment(
                from_user_id=debt_id,
                to_user_id=cred_id,
                amount_paise=transfer,
            )
        )

        rem_cred = cred_amt - transfer
        rem_debt = debt_amt - transfer
        if rem_cred > 0:
            heapq.heappush(creditors_heap, (-rem_cred, cred_id))
        if rem_debt > 0:
            heapq.heappush(debtors_heap, (-rem_debt, debt_id))

    return payments


def compute_pairwise_debts(
    member_ids: Iterable[str],
    expenses: Iterable[tuple[dict[str, int], dict[str, int]]],
    settlements: Iterable[SettlementPayment],
) -> list[SettlementPayment]:
    """Compute pairwise debts without cross-group cycle collapsing.

    Aggregates per-expense debtor-to-creditor obligations minus settlements, cancels
    only mutually opposing pairs (A <-> B), and forwards any zero-net departed nodes.
    """
    active_members = set(member_ids)
    pairwise: dict[tuple[str, str], int] = defaultdict(int)

    for payers, splits in expenses:
        if sum(payers.values()) != sum(splits.values()):
            raise ValueError("Expense payer total must equal split total")
        exp_net: dict[str, int] = defaultdict(int)
        for uid, amt in payers.items():
            exp_net[uid] += amt
        for uid, amt in splits.items():
            exp_net[uid] -= amt
        for edge in simplify_debts(dict(exp_net)):
            pairwise[(edge.from_user_id, edge.to_user_id)] += edge.amount_paise

    for tx in settlements:
        if tx.amount_paise <= 0:
            raise ValueError("Settlement amount must be greater than 0")
        pairwise[(tx.from_user_id, tx.to_user_id)] -= tx.amount_paise

    def _reduce_mutual_pairs(
        edges: dict[tuple[str, str], int],
    ) -> dict[tuple[str, str], int]:
        nodes = {u for pair in edges for u in pair}
        sorted_nodes = sorted(nodes)
        reduced: dict[tuple[str, str], int] = defaultdict(int)
        for i, u in enumerate(sorted_nodes):
            for v in sorted_nodes[i + 1 :]:
                net = edges.get((u, v), 0) - edges.get((v, u), 0)
                if net > 0:
                    reduced[(u, v)] = net
                elif net < 0:
                    reduced[(v, u)] = -net
        return reduced

    reduced = _reduce_mutual_pairs(pairwise)

    # Bypass any zero-net inactive participant so suggested transfers stay active-only
    all_nodes = {u for pair in reduced for u in pair}
    for inactive in sorted(all_nodes - active_members):
        incoming = sorted(
            (u, amt) for (u, v), amt in reduced.items() if v == inactive and amt > 0
        )
        outgoing = sorted(
            (v, amt) for (u, v), amt in reduced.items() if u == inactive and amt > 0
        )
        if not incoming or not outgoing:
            continue
        i_idx, o_idx = 0, 0
        in_rem = incoming[0][1]
        out_rem = outgoing[0][1]
        while i_idx < len(incoming) and o_idx < len(outgoing):
            src_u = incoming[i_idx][0]
            dst_v = outgoing[o_idx][0]
            transfer = min(in_rem, out_rem)
            if src_u != dst_v and transfer > 0:
                reduced[(src_u, dst_v)] += transfer
            reduced[(src_u, inactive)] -= transfer
            reduced[(inactive, dst_v)] -= transfer
            in_rem -= transfer
            out_rem -= transfer
            if in_rem == 0:
                i_idx += 1
                if i_idx < len(incoming):
                    in_rem = incoming[i_idx][1]
            if out_rem == 0:
                o_idx += 1
                if o_idx < len(outgoing):
                    out_rem = outgoing[o_idx][1]
        reduced = _reduce_mutual_pairs(reduced)

    payments = [
        SettlementPayment(from_user_id=u, to_user_id=v, amount_paise=amt)
        for (u, v), amt in reduced.items()
        if amt > 0 and u != v
    ]
    payments.sort(
        key=lambda item: (-item.amount_paise, item.from_user_id, item.to_user_id)
    )
    return payments


def build_upi_deep_link(
    *,
    payee_vpa: str,
    payee_name: str,
    amount_paise: int,
    note: str,
) -> str:
    """Build an NPCI-compatible upi://pay convenience URI using exact integer paise."""
    if amount_paise <= 0:
        raise ValueError("UPI amount_paise must be greater than 0")
    whole = amount_paise // 100
    rem = amount_paise % 100
    query = urlencode(
        {
            "pa": payee_vpa,
            "pn": payee_name,
            "am": f"{whole}.{rem:02d}",
            "cu": "INR",
            "tn": note[:80],
        }
    )
    return f"upi://pay?{query}"
