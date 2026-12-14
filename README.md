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
- Working Settle-Up flow that minimizes payments and records settlements
- Clean GitHub repository with `README.md`, short project notes (tools used, what broke, what you learned), and a 2-minute demo video



## My Proposed plan
I am a first-year student and a beginner in web development. I want to build this project step by step and learn how the frontend, backend, and database work together.

I plan to use React for the frontend, Node.js and Express for the backend, and Supabase for the database and authentication. I will first make the basic features work and then improve the app.

- **Week 1 — Setup and Groups:** Learn the basics, plan the database tables, and work on signup/login and creating a group.
- **Week 2 — Expenses:** Add expenses with equal, exact-amount, and percentage splits. Store amounts in paise and show the group’s expense history, with options to edit or delete expenses.
- **Week 3 — Balances and Settle-Up:** Show who owes whom and use a greedy debt-simplification algorithm to suggest payments. Add a way to record settlements and make the app mobile-friendly.
- **Week 4 — Testing and Demo:** Try the app with sample hostel or trip expenses, fix issues, deploy it, and record a short demo. If time allows, I may try UPI links or CSV export.

### Learning Resources

- [The Odin Project — Foundations](https://www.theodinproject.com/paths/foundations/courses/foundations) — web development basics.
- [React Learn](https://react.dev/learn) — React frontend basics.
- [Express Getting Started](https://expressjs.com/en/starter/installing.html) — backend routes with Express.
- [Supabase Quickstart](https://supabase.com/docs/guides/getting-started) — database and authentication setup.
- [Minimize Cash Flow Algorithm](https://www.geeksforgeeks.org/dsa/minimize-cash-flow-among-given-set-of-friends/) — background for the settle-up feature.