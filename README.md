# Clivora

Clinic appointment booking with video consultations, built for many independent clinics.
Patients book as guests. Doctors, clinic admins and a platform admin use role-based portals.

> Portfolio project. It runs on fake data only and must not be used with real patient information.

**Status:** Phase 5 (Video Consultations) — Implemented in codebase (pending verification, migration deployment, Agora credential setup, and manual browser QA).

- **Implemented in codebase (API & shared):** PostgreSQL/Prisma schema and migrations (including `video_consultations` and `video_recovery` OTP purpose), shared Zod contracts (`packages/shared`), staff auth/RBAC, password reset, clinic/branch/service/doctor/invite management, availability schedules, time off/closures, guest booking holds with email OTP, Razorpay test-mode payments and webhook reconciliation, private appointment lookup/cancellation/rescheduling, doctor email notifications, clinic admin & doctor appointment operations, external maintenance cleanup endpoint (`POST /internal/maintenance/cleanup`), and Agora-backed virtual video consultation APIs (`/doctor/appointments/:id/video*` and `/public/bookings/video/*` with OTP recovery).
- **Implemented in codebase (Web):** Staff login/reset/invite flows, role-protected portals (`/platform`, `/clinic`, `/doctor`), clinic admin operations, doctor dashboard/appointments/schedule, public guest booking wizard with Razorpay test-mode checkout, doctor video room (`/doctor/appointments/[id]/video`), and guest patient video room (`/consult/[clinicSlug]`) with fragment-token capture and OTP recovery.
- **Note:** Agora credentials (`AGORA_APP_ID` / `AGORA_APP_CERTIFICATE`) and the additive `20261230153000_phase5_video_consultations` migration must be configured/applied manually before live video calls can run. Recording, chat, screen sharing, and group calls are out of scope.

## Stack

| Part     | Choice                                         |
| -------- | ---------------------------------------------- |
| Web      | Next.js (App Router), TypeScript, Tailwind CSS |
| API      | Node.js, Express, TypeScript, Zod              |
| Shared   | `packages/shared`: Zod schemas and types       |
| Database | PostgreSQL on Neon, via Prisma                 |
| Video    | Agora RTC (`agora-token` + `agora-rtc-sdk-ng`) |
| Payments | Razorpay, test mode only                       |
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
