# Clivora

Clinic appointment booking with video consultations, built for many independent clinics.
Patients book as guests. Doctors, clinic admins and a platform admin use role-based portals.

> Portfolio project. It runs on fake data only and must not be used with real patient information.

**Status:** Phase 1 — In Progress.

- **Implemented in codebase (API & shared):** PostgreSQL/Prisma schema and migrations, shared Zod auth/error contracts, staff authentication API (`POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`), doctor invitation workflow, and Brevo HTTPS email service. Password reset and `tokenVersion` refresh-token invalidation are implemented in the codebase, pending the approved database migration and API deployment for hosted activation.
- **Implemented in codebase (Web):** Staff login (`/login`), in-memory access-token storage with HttpOnly refresh-cookie session restoration and single-flight refresh, and role-protected workspace shells (`/platform`, `/clinic`, `/doctor`) with UX-only `RoleGuard` and logout. Backend authorization and tenant isolation remain authoritative. Manual browser QA is still pending.
- **Pending:** Forgot-password/reset-password and doctor invitation acceptance UI, clinic management modules, guest appointment booking, payments (test mode), and video consultations.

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
