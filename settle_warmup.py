import heapq


def net_balance(debts):
    net = {}
    for debtor, creditor, amount in debts:
        net[debtor] = net.get(debtor, 0) - amount
        net[creditor] = net.get(creditor, 0) + amount
    assert sum(net.values()) == 0
    return net


def settle_up(net):
    h_debt = []
    h_credit = []
    for person, balance in net.items():
        if balance > 0:
            heapq.heappush(h_credit, (-balance, person))
        elif balance < 0:
            heapq.heappush(h_debt, (balance, person))
    payments = []
    while h_debt and h_credit:
        credit_amount, creditor = heapq.heappop(h_credit)
        debt_amount, debtor = heapq.heappop(h_debt)
        credit_amount = -credit_amount
        debt_amount = -debt_amount
        pay = min(debt_amount, credit_amount)
        payments.append((debtor, creditor, pay))
        if credit_amount - pay > 0:
            heapq.heappush(h_credit, (-(credit_amount - pay), creditor))
        if debt_amount - pay > 0:
            heapq.heappush(h_debt, (-(debt_amount - pay), debtor))
    return payments


n = int(input())
debts = []
for _ in range(n):
    debtor, creditor, amount = input().split()
    amount = int(amount)
    debts.append((debtor, creditor, amount))

print(settle_up(net_balance(debts)))
