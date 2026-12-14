# Expense Splitter

A full-stack web app for splitting shared expenses in IIT-R hostel life: a clean, practical Splitwise made for your room, mess table, trip, or club event. Users create groups, log expenses with **equal, exact-amount, or percentage** splits, track live balances of who owes whom, and get a **Settle-Up plan** that keeps the number of payments as low as possible, with a one-tap **UPI** link to pay each one.

> **Status:** Project proposal (initial PR). This document describes the planned approach and will be updated as the project is built.

---

## Table of Contents
1. [Problem Statement](#problem-statement)
2. [Core Features](#core-features)
3. [Our Innovations](#our-innovations)
4. [Tech Stack and Rationale](#tech-stack-and-rationale)
5. [Database Design](#database-design)
6. [Key Design Decisions](#key-design-decisions)
7. [4-Week Roadmap](#4-week-roadmap)
8. [Testing Plan](#testing-plan)
9. [Deliverables](#deliverables)
10. [Project Notes](#project-notes)

---

## Problem Statement

In a hostel, money moves informally: a group food order, a shared cab to the station, a trip kitty, a club event. Someone pays, everyone says "I'll give you later," and soon nobody remembers who owes whom. Existing apps solve this in general but are not built around how we actually pay (UPI) or how we actually spend (mess extras, cab shares, trips).

Expense Splitter keeps an accurate, transparent record for each group and reduces the pile of debts into the fewest payments needed to clear them.

## Core Features

- **Accounts:** sign-up and login with hashed passwords and token-based sessions.
- **Groups:** create a group, add members, and view members and balances.
- **Expenses with three split types:**
  - **Equal:** divided evenly among selected members.
  - **Exact:** each member's share is entered manually and must sum to the total.
  - **Percentage:** each member's percentage is entered and must sum to 100%.
- **Expense history:** per-group list with edit and delete.
- **Live balances:** who owes whom, updated after every change.
- **Settle-Up plan:** converts all group debts into a small set of transfers.
- **Record Settlement:** log a payment so balances update.
- **Mobile-friendly UI** (primary use is on phones).

## Our Innovations

Beyond the base specification, we plan four additions, plus an engineering-quality layer.

### 1. Smart Settle-Up with "Why this plan?" explanation
The Settle-Up screen does not only show the final payments. It also shows a **before vs. after** view: the original web of debts next to the simplified plan, with a summary such as *"7 payments reduced to 3."* A short step-by-step explanation walks through how the plan was built. This makes the algorithm transparent to users and demonstrates understanding of the logic behind it.

### 2. UPI payment links and QR codes
Each settlement line has a **Pay via UPI** button that opens the user's UPI app with the payee, amount, and note pre-filled using a standard `upi://pay` link. On desktop, the same link is shown as a QR code. No payment gateway is involved: the app never handles money or credentials, and the user confirms the payment inside their own UPI app.
- Users can optionally save a UPI ID on their profile (visible only to members of shared groups).
- Because a deep link cannot confirm that a payment succeeded, settlements are confirmed manually: the receiver taps **Mark as received**. This avoids false "settled" records.
- Behavior of prefilled links can differ between UPI apps, so we will test with several apps and document the results.

### 3. Hostel-native expense templates
One-tap presets for common campus situations, such as mess extras, group food order, cab share, trip kitty, and club event. Each template pre-fills the description, category, and a sensible default split type, so logging an expense takes seconds.

### 4. Audit trail (activity log)
Every add, edit, and delete of an expense or settlement is recorded in an append-only log, for example *"Rahul changed 'Dinner' from ₹800 to ₹900."* This builds trust in friend groups and gives every group a clear history of changes.

### Quality layer: correct money handling
- All amounts are stored as **integer paise**, never floating point.
- A documented, deterministic **remainder policy** handles splits that do not divide evenly (see below).
- Unit tests verify that split amounts always sum exactly to the expense total, and that applying a Settle-Up plan brings every member's net balance to exactly zero.

## Tech Stack and Rationale

| Layer | Choice |
|---|---|
| Frontend | React (JavaScript) |
| Backend | Node.js, Express |
| Database | MySQL (via `mysql2`) |
| Auth | JWT with bcrypt password hashing |
| Extras | `qrcode` (UPI QR codes), Jest (testing) |

### Why MySQL instead of MongoDB
We use the React/Node/Express stack with a **relational database** because the data is inherently relational:

1. **Relationships:** users, groups, expenses, and splits are connected through many-to-many links and foreign keys, which SQL models directly.
2. **Atomic writes:** adding an expense inserts one expense row and several split rows, which must succeed or fail together. MySQL transactions handle this by default.
3. **Balances are aggregations:** "how much does each person owe?" is a natural `SUM ... GROUP BY` query.
4. **Integrity at the database level:** foreign keys and `NOT NULL`/`CHECK` constraints prevent orphaned splits and invalid amounts, which matters for money data.

## Database Design

The four core tables (`users`, `groups`, `expenses`, `splits`) are extended with supporting tables needed for the features above.

| Table | Purpose | Key columns |
|---|---|---|
| `users` | Accounts | `id`, `name`, `email`, `password_hash`, `upi_id` (optional) |
| `groups` | Expense groups | `id`, `name`, `created_by`, `created_at` |
| `group_members` | Who belongs to which group | `group_id`, `user_id` |
| `expenses` | One row per expense | `id`, `group_id`, `paid_by`, `description`, `amount_paise`, `split_type`, `template`, `created_at` |
| `splits` | Each member's share of an expense | `id`, `expense_id`, `user_id`, `share_paise` |
| `settlements` | Recorded payments between members | `id`, `group_id`, `from_user`, `to_user`, `amount_paise`, `status`, `created_at` |
| `activity_log` | Append-only audit trail | `id`, `group_id`, `user_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `created_at` |

*The schema is a starting design and may be refined during Week 1.*

## Key Design Decisions

### Integer paise and the remainder policy
Money is stored as integer paise (₹1 = 100 paise) to avoid floating-point rounding errors. When an amount does not divide evenly (for example ₹100.00 among 3 people), the leftover paise are assigned **one each to participants in ascending user-ID order**, so the result is deterministic and the shares always add up exactly to the total. Percentage splits use the same approach (floor each share, then distribute the leftover paise).

### Settle-Up algorithm
1. For each member, compute the **net balance** = (total paid) − (total owed) ± recorded settlements.
2. Split members into **creditors** (positive balance) and **debtors** (negative balance).
3. Repeatedly match the **largest debtor with the largest creditor**, transferring the smaller of the two amounts, until all balances are zero.

This greedy approach clears a group of *n* people in **at most n − 1 payments**. Finding the absolute minimum is a harder problem in general (it relates to partitioning balances into the largest number of zero-sum subgroups), so we describe our plan as *minimized in practice* and may add a subgroup optimization as a stretch goal.

### Transactions and integrity
Creating or editing an expense and its splits runs inside a single database transaction. The server also validates that splits sum exactly to the total before saving.

## 4-Week Roadmap

- **Week 1: Web and Database Basics.** Learn the stack, finalize the schema, set up the Express server and MySQL connection, and build signup/login plus group creation saved to the database.
- **Week 2: Expense Tracking (Core MVP).** Build the Add Expense form with Equal, Exact, and Percentage splits (integer paise), group expense history with edit/delete, and the audit-trail logging. Add unit tests for split calculations and the remainder policy.
- **Week 3: Settle-Up and UI.** Implement the Settle-Up algorithm and the "Why this plan?" before/after view, the Record Settlement flow, UPI links and QR codes, hostel expense templates, and a clean mobile-friendly UI.
- **Week 4: Testing, Polish, and Demo.** Test with 3–4 friends on real hostel/trip bills, test UPI links across several apps, fix edge cases, deploy live, and record a 2-minute demo video. *(Stretch: CSV export.)*

## Testing Plan

- **Unit tests:** split calculations (equal/exact/percentage), remainder handling, and validation (sums must match).
- **Settle-Up property check:** after applying the generated plan, every member's net balance is exactly zero, tested on many random scenarios.
- **Manual/real-world testing:** 3–4 friends using real bills from the hostel and a trip.
- **UPI link testing:** verify prefilled payment links on multiple UPI apps and record what works and what does not.

## Deliverables

- Deployed web app with user accounts, groups, and equal/exact/percentage splits
- Working Settle-Up flow that minimizes payments, with UPI links and recorded settlements
- Clean GitHub repository with this `README.md`, short project notes, and a 2-minute demo video

## Project Notes

*To be filled in as the project progresses:*
- **Tools used:** _TBD_
- **What broke:** _TBD_
- **What we learned:** _TBD_

---

## How to Run (to be completed)

```bash
# Backend
cd server
npm install
# configure .env with DB credentials and JWT secret
npm run dev

# Frontend
cd client
npm install
npm start
```


## Contributor Implementation Plan

I will implement the application incrementally while preserving the existing React/Vite frontend and the project requirements above.

1. **Backend foundation:** Set up a modular Node.js/Express API, MySQL connection, schema, environment configuration, and health check.
2. **Accounts and groups:** Add secure registration/login, protected routes, group creation, and membership management.
3. **Expense engine:** Implement create/edit/delete operations and equal, exact, and percentage splits using integer paise and deterministic remainder allocation.
4. **Balances and settlements:** Derive member balances from recorded expenses and settlements, implement the documented greedy Settle-Up approach, and add manual settlement confirmation.
5. **Hostel-focused experience:** Integrate the existing React interface with the API, then add templates, UPI links/QR codes, and the activity history.
6. **Verification and delivery:** Add unit and API tests, verify financial invariants and authorization boundaries, document setup, and prepare a deployment/demo.

### Contribution Practices

- Keep each pull request focused on one logical feature or fix.
- Use descriptive Conventional Commit messages.
- Add or update tests alongside financial and API changes.
- Never commit secrets, local environment files, or generated dependencies.
- Submit subsequent feature pull requests against the contributor branch created by the maintainer, as required by the repository guidelines.

This is an initial implementation plan; details may be adjusted after validating the existing code and agreeing on integration boundaries.
