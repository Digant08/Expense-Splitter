# Expense Splitter

> Status: initial proposal. Details may change as I build.

## Features (planned)

- Sign up, log in with channeli or IIT-R id and create groups
- Add, edit and delete expenses with **equal**, **exact amount** or **percentage** splits
- Group expense history and live balances
- **Settle-Up** plan with simplify debts that keeps the number of payments to a minimum
- Record settlements

Stretch goals: UPI payment links.

## Tech Stack

| Layer    | Choice                     |
|----------|----------------------------|
| Frontend | React (JavaScript), Vite   |
| Backend  | Node.js, Express           |
| Database | MySQL                      |

## Proposed Approach

### Data model

Core tables: `users`, `groups`, `expenses`, `splits`.

I also plan to add two supporting tables:

- `group_members`: links users to groups (a many-to-many relationship)
- `settlements`: records payments made between members

### Money handling

- All amounts are stored as **integer paise** to avoid floating-point errors.
- Leftover paise from a division are assigned in a fixed order, so the splits always add up to the total. For example, ₹100 split three ways becomes ₹33.34, ₹33.33 and ₹33.33.
- Percentage splits must total exactly 100%.
- The server validates every split before saving it.

### Balances and Settle-Up

Balances are calculated from expenses and settlements instead of being stored separately, so edits and deletes cannot leave them out of date.

For Settle-Up:

1. Compute each member's net balance.
2. Start with a greedy method: repeatedly match the largest debtor with the largest creditor. This needs at most *n − 1* payments for *n* members, but is not always the minimum.
3. Then improve it for small groups with an exact search, which splits members into as many zero-sum subgroups as possible.

