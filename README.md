# Expense Splitter — IITR Hostel Edition

A full-stack expense-sharing application designed for IIT Roorkee hostel life. It aims to simplify shared expenses among roommates, mess groups, friends on trips, and club members.

Users will be able to create groups, record expenses, split bills using equal, exact-amount, or percentage-based splits, track outstanding balances, and generate an optimized Settle-Up plan that minimizes the number of transactions.

## Technology Stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React, TypeScript, Vite | Planned |
| Styling | Tailwind CSS | Planned |
| Backend | Node.js, Express, TypeScript | Foundation implemented |
| Database | PostgreSQL | Planned |
| ORM | Prisma | Planned |
| Authentication | To be finalized | Planned |
| Testing | To be finalized | Planned |
| Version Control | Git, GitHub | In use |

## Architecture

The application follows a client-server architecture.

- **Frontend:** React will provide the user interface and communicate with the backend through REST APIs.
- **Backend:** Express handles API requests. Business logic will be organized into separate modules and services as development progresses.
- **Database:** PostgreSQL will persist users, groups, expenses, splits, and settlements.
- **Backend structure:** Routes, controllers, services, middleware, and database access will be separated to maintain modularity and clear responsibilities.

### Current Backend Implementation

The Express + TypeScript backend foundation currently includes:

- Express application initialization.
- JSON request-body parsing.
- Environment-variable loading using dotenv.
- Environment configuration and port validation.
- Versioned API route structure (`/api/v1`).
- Health-check endpoint.
- Centralized 404 handling.
- Centralized error-handling middleware.

### Repository Structure

```text
Expense-Splitter/
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── expenses/
│   │   │   ├── groups/
│   │   │   ├── settlements/
│   │   │   └── users/
│   │   ├── routes/
│   │   │   └── health.routes.ts
│   │   ├── types/
│   │   ├── utils/
│   │   ├── app.ts
│   │   └── index.ts
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   └── tsconfig.json
└── client/                 # Planned
```

## Getting Started

### Prerequisites

- Node.js
- npm
- Git

### Backend Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/The-Dark-Kode/Expense-Splitter.git
   cd Expense-Splitter
   ```

2. Navigate to the backend:

   ```bash
   cd server
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Create a local environment file if one does not already exist:

   ```powershell
   Copy-Item .env.example .env
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

The server runs at `http://localhost:3000` when using the example environment configuration.

### Available Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server with automatic restarts |
| `npm run typecheck` | Check TypeScript types without generating JavaScript |
| `npm run build` | Compile TypeScript into JavaScript in `dist/` |
| `npm start` | Run the compiled application |

### Environment Variables

The backend uses a `.env` file for local configuration.

```env
PORT=3000
NODE_ENV=development
```

Do not commit `.env` files or secrets. Use `.env.example` as the configuration template.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Basic API status |
| GET | `/api/v1/health` | Backend health check |

## Planned Features

1. **User Management:** User registration, login, and authentication.
2. **Group Management:** Create groups and manage members.
3. **Expense Management:** Add, edit, and delete shared expenses.
4. **Flexible Splits:** Support equal, exact-amount, and percentage-based splits.
5. **Balance Calculation:** Track how much each member owes or is owed.
6. **Settle-Up:** Use a greedy debt-simplification algorithm to minimize the number of transactions.
7. **Settlement Recording:** Record payments made between group members.
8. **Responsive Interface:** Provide a mobile-friendly experience.

## Implementation Roadmap

### Week 1 — Foundation and Database Design
- Finalize application architecture.
- Set up the development environment.
- Design the relational database schema.
- Implement user authentication and group management.

### Week 2 — Expense Management
- Implement expense creation, editing, and deletion.
- Support equal, exact-amount, and percentage-based splits.
- Store monetary values as integer paise to avoid floating-point precision issues.
- Implement expense history and group balance calculations.

### Week 3 — Settlement Engine and User Experience
- Implement the greedy debt-simplification algorithm.
- Add settlement recording functionality.
- Integrate frontend and backend features.
- Build a responsive, mobile-friendly interface.

### Week 4 — Testing and Deployment
- Test APIs and write unit and integration tests.
- Test with realistic hostel expense scenarios and handle edge cases.
- Deploy the application.
- Prepare project documentation and a short demo.

## Engineering Principles

- Maintain separation of concerns through a modular architecture.
- Follow REST API design principles.
- Store monetary values as integer paise to avoid floating-point precision issues.
- Implement authentication, authorization, and input validation.
- Keep business logic separate from route handlers.
- Write modular, maintainable, and testable code.
- Use meaningful Git commits and small, focused pull requests.
- Document important implementation decisions and lessons learned.

## Expected Deliverables

- A deployed expense-sharing application.
- User accounts and group management.
- Equal, exact-amount, and percentage-based expense splitting.
- Accurate group balances and an optimized Settle-Up feature.
- Settlement recording.
- Project documentation and a two-minute demo.

Optional extensions include UPI payment links and CSV export.
