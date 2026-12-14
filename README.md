# Expense Splitter 

A full-stack web app for splitting shared expenses in IIT-R hostel life—a clean, practical Splitwise made for your room, mess table, trip, or club event. Users can create groups, log expenses with equal, exact amount, or percentage splits, track live balances of who owes whom, and get a Settle-Up plan that minimizes the total number of payments needed.


## Tech Stack
- **Frontend:** React (JavaScript)
- **Backend:** Node.js, Express
- **Database:** MySQL
- Or any other techstack that you may be comfortable with

## 4-Week Roadmap (Learn + Build)
- **Week 1 — Web & Database Basics:** Learn the stack, design the 4 core tables (`users`, `groups`, `expenses`, `splits`), and build basic login/signup + creating a group saved to the database.
- **Week 2 — Expense Tracking (Core MVP):** Build the "Add Expense" form supporting Equal, Exact, and Percentage splits (storing amounts in integer paise to avoid rounding errors), plus group expense history and edit/delete.
- **Week 3 — Settle-Up Plan & UI:** Implement the Settle-Up logic that reduces group debts into the fewest possible transfers, add a "Record Settlement" button, and build a clean, mobile-friendly UI.
- **Week 4 — Testing, Stretch & Demo:** Test with 3–4 friends on real hostel/trip bills, fix edge cases, deploy live, and record a 2-minute demo video. *(Optional stretch: UPI payment links or CSV export.)*

## How to Get Started & Contribute
1. **Fork** this repository to your own GitHub account.
2. Open an **initial Pull Request (PR) against `main`** containing just a `README.md` (with your brief plan/proposed approach—it doesn't need to be final yet).
3. Once your initial PR is submitted, a separate branch named after your **GitHub username** will be created in this repository, and your PR will be redirected to that branch.
4. For all subsequent work, submit PRs targeting **your own branch** (not `main`) with small, clear commits.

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
- Working Settle-Up flow that minimizes payments and records settlements
- Clean GitHub repository with `README.md`, short project notes (tools used, what broke, what you learned), and a 2-minute demo video
