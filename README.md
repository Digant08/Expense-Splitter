# SplitIt — Expense Splitter

**Proposed by:** Digant (`@Digant08`)  
**Track:** Tinkering Lab Winter Project 2026

## Overview

**SplitIt** is a mobile-first, installable expense-splitting web app built in Indian Rupees (`₹`) for everyday IIT-R student life—hostel rooms, mess bills, group trips, and club events.

Users can form groups via invite links, log shared expenses with flexible split modes, track live who-owes-whom balances, and settle up with the minimum number of transfers using UPI.

## Proposed Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, TanStack Query, React Router, PWA (`vite-plugin-pwa`)
- **Backend:** Python FastAPI, Pydantic v2, SQLAlchemy 2 (async), Alembic
- **Database & Auth:** Supabase PostgreSQL with Row Level Security (RLS) and Supabase Auth (Email + 6-digit OTP verification & Google OAuth)
- **Hosting (Target):** Vercel (Frontend) + Render (Backend API) + Supabase (Managed Postgres & Storage)

## Core Architecture Highlights

1. **Integer-Paise Money Engine:** All monetary values are stored and calculated in integer paise (`₹1 = 100 paise`) instead of floating-point numbers, with deterministic remainder distribution so split totals always match the bill to the exact paisa.
2. **Minimum-Transfer Settle-Up Plan:** Computes each member's net balance in a group and applies a greedy net-creditor/net-debtor matching algorithm to reduce `N`-person debts down to the fewest possible transfers.
3. **UPI-First Settlement Flow:** Generates `upi://pay` deep links on mobile/touch devices and scannable UPI QR codes on desktop, paired with one-tap settlement recording and undo support.

## 4-Week Implementation Plan

- **Week 1 — Web & Database Basics:**
  - Set up FastAPI + SQLAlchemy async backend scaffold and core Supabase PostgreSQL migrations (`profiles`, `groups`, `group_members`, `group_invites`, auth triggers).
  - Build React + Tailwind theme/UI primitives, Auth flows (Email OTP signup, login, password reset, Google OAuth), Dashboard, Group creation, and Invite-link joining.

- **Week 2 — Expense Tracking (Core MVP):**
  - Implement integer-paise money utilities on both frontend and backend with unit tests.
  - Build expense creation/editing with **Equal**, **Exact**, **Percentage**, and **Shares** splits, multi-payer support, receipt uploads, comments, search/filtering, soft-delete + Undo, and 1:1 Friends tracking.

- **Week 3 — Settle-Up Plan, UPI & UI Polish:**
  - Implement the min-cash-flow debt simplification endpoint and interactive Settle-Up plan.
  - Add settlement recording + Undo, device-aware UPI payment links/QR codes, Activity feed, and payment reminders/notifications.

- **Week 4 — Testing, Stretch Features, Docs & Demo:**
  - Add Hostel Mess Attendance mode, recurring bills, group spending analytics (charts + CSV/PDF export), PWA offline caching, and Supabase Realtime sync.
  - Harden RLS/security policies, expand automated unit + Playwright/Axe accessibility tests, deploy live, and prepare documentation + a 2-minute demo walkthrough.
