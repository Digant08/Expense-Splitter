import pytest
from hypothesis import given
from hypothesis import strategies as st

from app.core.money import (
    SettlementPayment,
    build_upi_deep_link,
    compute_net_balances,
    compute_pairwise_debts,
    simplify_debts,
    split_equal,
    split_percentage,
    split_shares,
    validate_exact_amounts,
)


def test_split_examples_exact_paise() -> None:
    eq = split_equal(1000, ["a", "b", "c"])
    assert eq == {"a": 334, "b": 333, "c": 333}
    assert sum(eq.values()) == 1000

    pct = split_percentage(1001, {"a": 3334, "b": 3333, "c": 3333})
    assert sum(pct.values()) == 1001

    sh = split_shares(315000, {"a": 2, "b": 1, "c": 1, "d": 1})
    assert sh == {"a": 126000, "b": 63000, "c": 63000, "d": 63000}

    with pytest.raises(ValueError):
        validate_exact_amounts(1000, {"a": 500, "b": 499})


@given(
    total_paise=st.integers(min_value=1, max_value=50_000_000),
    member_count=st.integers(min_value=1, max_value=12),
)
def test_property_equal_split_preserves_total(
    total_paise: int, member_count: int
) -> None:
    members = [f"u{i}" for i in range(member_count)]
    splits = split_equal(total_paise, members)
    assert sum(splits.values()) == total_paise
    assert all(val >= 0 for val in splits.values())


@given(
    total_paise=st.integers(min_value=1, max_value=50_000_000),
    weights=st.lists(st.integers(min_value=1, max_value=20), min_size=1, max_size=10),
)
def test_property_shares_and_percentages_preserve_total(
    total_paise: int, weights: list[int]
) -> None:
    shares_map = {f"u{i}": w for i, w in enumerate(weights)}
    share_splits = split_shares(total_paise, shares_map)
    assert sum(share_splits.values()) == total_paise

    # Normalize weights into exact basis points summing to 10_000
    bp_map = split_shares(10_000, shares_map)
    pct_splits = split_percentage(total_paise, bp_map)
    assert sum(pct_splits.values()) == total_paise


@given(
    data=st.data(),
    member_count=st.integers(min_value=2, max_value=8),
)
def test_property_balances_zero_sum_and_simplify_clears_all(
    data: st.DataObject, member_count: int
) -> None:
    members = [f"u{i}" for i in range(member_count)]
    expense_count = data.draw(st.integers(min_value=1, max_value=8))
    expenses: list[tuple[dict[str, int], dict[str, int]]] = []

    for _ in range(expense_count):
        total = data.draw(st.integers(min_value=10, max_value=500_000))
        payer_weights = {
            m: data.draw(st.integers(min_value=0, max_value=5)) for m in members
        }
        if sum(payer_weights.values()) == 0:
            payer_weights[members[0]] = 1
        payers = split_shares(total, payer_weights)

        split_weights = {
            m: data.draw(st.integers(min_value=0, max_value=5)) for m in members
        }
        if sum(split_weights.values()) == 0:
            split_weights[members[-1]] = 1
        splits = split_shares(total, split_weights)
        expenses.append((payers, splits))

    settlements: list[SettlementPayment] = []
    settle_count = data.draw(st.integers(min_value=0, max_value=4))
    for _ in range(settle_count):
        src = data.draw(st.sampled_from(members))
        dst = data.draw(st.sampled_from([m for m in members if m != src]))
        amt = data.draw(st.integers(min_value=1, max_value=50_000))
        settlements.append(SettlementPayment(src, dst, amt))

    net = compute_net_balances(members, expenses, settlements)
    assert sum(net.values()) == 0

    simplified = simplify_debts(net)
    assert len(simplified) <= len(members) - 1
    assert all(tx.amount_paise > 0 for tx in simplified)

    after = compute_net_balances(members, expenses, [*settlements, *simplified])
    assert all(bal == 0 for bal in after.values())

    pairwise = compute_pairwise_debts(members, expenses, settlements)
    assert all(tx.amount_paise > 0 for tx in pairwise)
    assert all(tx.from_user_id != tx.to_user_id for tx in pairwise)
    after_pairwise = compute_net_balances(members, expenses, [*settlements, *pairwise])
    assert all(bal == 0 for bal in after_pairwise.values())


def test_pairwise_vs_simplified_debts_and_upi_deep_link() -> None:
    # Chain: A paid ₹100 for B; B paid ₹100 for C -> net balances: A +100, B 0, C -100
    members = ["a", "b", "c"]
    expenses = [
        ({"a": 10_000}, {"b": 10_000}),
        ({"b": 10_000}, {"c": 10_000}),
    ]
    net = compute_net_balances(members, expenses, [])
    assert net == {"a": 10_000, "b": 0, "c": -10_000}

    simplified = simplify_debts(net)
    assert simplified == [SettlementPayment("c", "a", 10_000)]

    pairwise = compute_pairwise_debts(members, expenses, [])
    assert sorted(
        (tx.from_user_id, tx.to_user_id, tx.amount_paise) for tx in pairwise
    ) == [("b", "a", 10_000), ("c", "b", 10_000)]

    # Inactive zero-net intermediary bypass
    active_only = compute_pairwise_debts(["a", "c"], expenses, [])
    assert active_only == [SettlementPayment("c", "a", 10_000)]

    upi_url = build_upi_deep_link(
        payee_vpa="aarav@okaxis",
        payee_name="Aarav Mehta",
        amount_paise=12350,
        note="Goa Trip Settle",
    )
    assert upi_url.startswith("upi://pay?")
    assert "pa=aarav%40okaxis" in upi_url
    assert "am=123.50" in upi_url
    assert "cu=INR" in upi_url


@given(
    total_paise=st.integers(min_value=1, max_value=5_000_000),
    attendance=st.lists(
        st.integers(min_value=0, max_value=31),
        min_size=1,
        max_size=12,
    ),
)
def test_property_mess_attendance_shares_preserve_total(
    total_paise: int,
    attendance: list[int],
) -> None:
    if sum(attendance) == 0:
        attendance = [1, *attendance[1:]]
    shares = {f"m{idx}": days for idx, days in enumerate(attendance) if days > 0}
    result = split_shares(total_paise, shares)
    assert sum(result.values()) == total_paise
    assert all(val >= 0 for val in result.values())
    if total_paise >= sum(shares.values()):
        assert all(val > 0 for val in result.values())
