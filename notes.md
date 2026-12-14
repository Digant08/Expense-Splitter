# Project Notes

## Dec 11–12
- **Built:** FastAPI `/hello`, GitHub repo, club proposal PR, net-balance script
- **Broke:** balance updates hit the same person; `.get()` didn't store anything
- **Fixed:** debtor −, creditor +; used `.get()` inside an assignment
- **Learned:** paise not floats, forks/PRs, `.gitignore`, `--amend`
- **Next:** greedy settle-up (heaps), SQL basics

## Dec 14
- **Built:** greedy settle-up with heaps (6 debts → 3 payments), all 6 SQLModel tables
- **Broke:** `{}` made a set, not a tuple; forgot to make debt positive; `"User.id"`; `sqlite://`
- **Fixed:** used `()`; negated debt; lowercase `"user.id"`; `sqlite:///`
- **Learned:** heaps (negative trick for max), primary/foreign keys, SQLModel tables
- **Next:** register/login (bcrypt, JWT), first database endpoints
