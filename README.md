# StudPlan

StudPlan is a non-commercial coursework planner built by students. Instructors publish assignments to study groups, and students track their own deadlines and progress.

- [`frontend/`](frontend/) — Next.js, React, TypeScript, and Tailwind CSS.
- [`backend/`](backend/) — NestJS REST API, Prisma, and PostgreSQL. Next.js forwards `/api` requests to NestJS.
- [`presentation/`](presentation/) — slides and speaker notes for the project presentation.

## Run locally

You need Node.js 24, pnpm 11 (`11.25.0` is pinned in `package.json`), and Docker Compose. From the repository root:

```bash
pnpm install --frozen-lockfile
docker compose up -d --wait db
test -f backend/.env || cp backend/.env.example backend/.env
pnpm db:migrate
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Docker Compose runs only PostgreSQL (`127.0.0.1:5433`); the NestJS API runs on `127.0.0.1:3001` by default. PostgreSQL data persists in the `studplan-db` Compose volume. To use a different database, change `DATABASE_URL` in `backend/.env`. If you change the API address, set `BACKEND_URL` before starting the Next.js dev server or building the app.

## Try both roles

The app opens in Russian by default. On the sign-in screen, choose **English** from the language selector labeled **Язык** to follow the steps below.

1. **Instructor:** Sign in as `teacher` using the password set in `DEMO_TEACHER_PASSWORD` in `backend/.env`. The example file contains a password for local demos. Create a group under **Study groups** and copy its 12-character invite code. Add an assignment with a due date and select one or more groups to publish it to.
2. **Student:** Sign out or open a private window. Choose **Register as a student**, then enter the invite code under **My group**. The assignment appears in your list. Mark it complete to update your own progress. Students can join one group and cannot switch groups in this demo.
3. **Check progress:** Sign back in as the instructor, or refresh the instructor dashboard if you kept it open. The assignment card shows how many students in each group marked it complete. These are completion counts, not grades; instructors do not see individual completion records.

Instructors manage only their own assignments. An assignment is created once, even when published to several groups. Select **Edit** to add more groups without removing the ones already selected. The assignment form lets you search by group name without losing your selection. Cards show up to three groups by default; expand them to see the rest. Use **Filter by group** to narrow the list and see the selected group's progress first on each card.

### Language and theme

The sign-in screen and both dashboards have **Language** and **Theme** selectors. The interface is available in Russian and English, including dates and app messages. Group names and assignment content are shown as entered. Choose **Light** or **Dark** to set a theme, or **System** to follow your device's color scheme. Both preferences are saved in the current browser and stay in place after reloading or signing out.

## Development commands

```bash
pnpm lint        # Lint the frontend
pnpm build       # Build both apps
pnpm start       # Start both production builds; stop the dev servers first
pnpm db:migrate  # Apply pending database migrations
```

### NixOS without Docker

Use a local PostgreSQL 17 cluster instead of the Compose database. With Node.js and pnpm available, run these commands from the repository root. Run `initdb`, `createuser`, and `createdb` only when setting up the cluster for the first time.

```bash
nix shell nixpkgs#postgresql_17 nixpkgs#prisma-engines_7
export PRISMA_SCHEMA_ENGINE_BINARY="$(command -v schema-engine)"
initdb --auth=trust -D .postgres
pg_ctl -D .postgres -o '-h 127.0.0.1 -p 5433 -k /tmp' -w start
createuser -h 127.0.0.1 -p 5433 studplan
createdb -h 127.0.0.1 -p 5433 -O studplan studplan
test -f backend/.env || cp backend/.env.example backend/.env
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

On subsequent runs, enter the Nix shell again, export the Prisma engine path, and start the existing cluster with `pg_ctl`. To stop it, run `pg_ctl -D .postgres -m fast stop`. The `trust` configuration is for local development on a trusted machine only.

## API reference

| Area | Endpoints |
| --- | --- |
| Authentication | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` |
| Groups | `GET /api/groups`, `POST /api/groups`, `POST /api/groups/join` |
| Assignments | `GET /api/tasks`, `POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id` |
| Personal completion | `PATCH /api/tasks/:id/completion` |

The API expects due dates in `YYYY-MM-DD` format. Accounts, group memberships, assignments, and completion records are stored in PostgreSQL. Sessions are kept in memory and expire after eight hours or when NestJS restarts.

**Local demo only.** Do not expose the app with the example credentials. Before any public deployment, replace the demo credentials, serve it over HTTPS with `SESSION_COOKIE_SECURE=true`, rate-limit sign-in attempts, and use a persistent session store.
