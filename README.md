# Clivora

Clinic appointment booking with video consultations, built for many independent clinics.
Patients book as guests. Doctors, clinic admins and a platform admin use role-based portals.

> Portfolio project. It runs on fake data only and must not be used with real patient information.

**Status:** Phase 2 — Implemented in codebase (pending manual verification and hosted deployment).

- **Implemented in codebase (API & shared):** PostgreSQL/Prisma schema and migrations, shared Zod auth/error/clinic/branch/service/doctor/invite contracts (including `inviteTokenSchema` and `updateClinicSettingsSchema`), staff authentication API (`POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`), password reset, platform clinic management (`GET/POST /platform/clinics`, `PATCH /platform/clinics/:id`), clinic self-service settings (`GET/PATCH /clinic/settings`), clinic branch management (`GET/POST /clinic/branches`, `PATCH /clinic/branches/:id`), clinic service management (`GET/POST /clinic/services`, `PATCH /clinic/services/:id`), clinic doctor profile and branch/service assignment APIs (`/clinic/doctors`), rate-limited doctor and clinic-admin invitation workflows (`POST /invites/doctors`, `POST /invites/clinic-admins`, `POST /invites/accept`, `POST /invites/clinic-admins/accept`), and Brevo HTTPS email service.
- **Implemented in codebase (Web):** Staff login (`/login`), forgot-password and reset-password flows (`/forgot-password`, `/reset-password`), public invitation acceptance flows (`/accept-invite`, `/accept-invite/clinic-admin`) with `Referrer-Policy: no-referrer`, in-memory access-token storage with HttpOnly refresh-cookie session restoration and single-flight refresh, TanStack Query server-state layer, role-protected workspace shells (`/platform`, `/clinic`, `/doctor`) with UX-only `RoleGuard`, overview hub pages linking to implemented modules, Platform Admin clinic management and clinic-admin invitation creation (`/platform/clinics`), and Clinic Admin branch (`/clinic/branches`), service (`/clinic/services`), doctor management plus doctor invitation creation (`/clinic/doctors`), and clinic settings (`/clinic/settings`). Backend authorization and tenant isolation remain authoritative. End-to-end manual browser QA against the live API is pending.
- **Pending:** Phase 3+ features (doctor availability schedules, guest appointment booking, payments in test mode, and video consultations), plus any owner-approved additions such as pending invitation listing/revocation.

## Stack

| Part     | Choice                                         |
| -------- | ---------------------------------------------- |
| Web      | Next.js (App Router), TypeScript, Tailwind CSS |
| API      | Node.js, Express, TypeScript, Zod              |
| Shared   | `packages/shared`: Zod schemas and types       |
| Database | PostgreSQL on Neon, via Prisma                 |
| Video    | Agora (Phase 5)                                |
| Payments | Razorpay, test mode only (Phase 4)             |
| CI       | GitHub Actions                                 |

## Quick start

You need Node 22 and pnpm 10 (`corepack enable` installs the right pnpm).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/health

## Scripts

| Command             | What it does                          |
| ------------------- | ------------------------------------- |
| `pnpm dev`          | Runs the API and the web app together |
| `pnpm build`        | Builds every package                  |
| `pnpm lint`         | Runs ESLint                           |
| `pnpm format`       | Formats the code with Prettier        |
| `pnpm format:check` | Checks formatting (used in CI)        |
| `pnpm typecheck`    | Type-checks every package             |
| `pnpm test`         | Runs every test suite                 |

## Structure

```text
apps/
  api/         Express API
  web/         Next.js app
packages/
  shared/      Zod schemas and types used by both apps
docs/
  SETUP.md     Accounts, deployment and GitHub setup
  LIMITS.md    Free-tier limits to verify
```

## Docs

- [Setup and deployment](docs/SETUP.md)
- [Free-tier limits](docs/LIMITS.md)

## License

[MIT](LICENSE)
