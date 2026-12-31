# Clivora

A multi-tenant clinic appointment booking and 1:1 video-consultation platform. Patients book and manage visits as guests without creating accounts; clinic staff (`platform_admin`, `clinic_admin`, `doctor`) operate through isolated, role-gated portals.

> **Portfolio project:** Uses synthetic data only. Payments run exclusively in Razorpay test mode. Do not use this application with real patient or clinical data.

## Highlights

- **Multi-tenant by design:** Clinic isolation is enforced across verified JWT claims, Prisma query filters, and composite foreign keys (`[id, clinicId]`).
- **Concurrency-safe bookings:** Temporary slot holds, email OTP verification, global lock ordering (`clinics FOR SHARE` → `doctors FOR UPDATE`), and a PostgreSQL `btree_gist` exclusion constraint prevent double bookings under concurrent requests.
- **Payment & webhook reconciliation:** Razorpay test-mode checkout paired with an idempotent, raw-body HMAC-verified webhook endpoint (`POST /public/bookings/webhooks/razorpay`) handles closed-browser captures, late payments, retries, and refund-review boundaries safely.
- **1:1 video consultations:** Agora RTC rooms linked 1:1 to virtual appointments, with post-commit token signing, bounded join windows, duplicate-tab protection, and OTP-based link recovery for guests.
- **Post-consultation & patient experience:** Consultation wrap-up notes, draft-to-published prescriptions with server-streamed `pdfkit` PDF downloads, clinic directory search and city filtering, follow-up booking prefill, post-visit feedback ratings, and OTP-gated patient appointment history without patient accounts.
- **Production-minded frontend:** Next.js App Router with feature-first architecture, TanStack Query caching keyed by `clinicId`, custom accessible dropdown/calendar controls, toast feedback, and responsive mobile layouts.

## System Architecture

```mermaid
flowchart LR
    Browser["Web App (Next.js 15, React 19, Vercel)"]
    API["REST API (Express, TypeScript, Render)"]
    DB[("PostgreSQL (Prisma 7, btree_gist, Neon)")]
    Razorpay["Razorpay (Test Mode + Webhooks)"]
    Brevo["Brevo (HTTPS Email API)"]
    Agora["Agora RTC (1:1 Video Rooms)"]

    Browser -->|"REST JSON + Bearer JWT + HttpOnly Refresh"| API
    Browser <-->|"WebRTC Media"| Agora
    API -->|"Parameterized Queries and Transactions"| DB
    API -->|"Orders and Signatures"| Razorpay
    Razorpay -->|"Signed Webhooks (Raw Body)"| API
    API -->|"OTP, Confirmations, Alerts (443)"| Brevo
    API -.->|"Signs Short-Lived RTC Tokens"| Agora
```

## Capabilities by Role

| Role               | Key Capabilities                                                                                                                                                                                                                                                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Guest Patient**  | Browse clinics (`/book`), multi-step booking wizard with live summary & 10-minute slot hold (`/book/[clinicSlug]`), email OTP verification, pay-at-clinic or Razorpay test-mode checkout, private lookup/reschedule/cancel (`/manage`), and virtual video room with OTP recovery (`/consult/[clinicSlug]`). |
| **Doctor**         | Overview dashboard with inline appointment detail modal (`/doctor`), searchable/filterable appointments with completion and no-show actions (`/doctor/appointments`), weekly availability & time-off management, and doctor video consultation room (`/doctor/appointments/[id]/video`).                    |
| **Clinic Admin**   | Appointment overview, filtering, cancellation with refund-review tracking, and CRUD workspaces for branches, services, doctors (including assignments & invites), closures, and clinic settings (`/clinic/*`).                                                                                              |
| **Platform Admin** | Platform overview and clinic onboarding, configuration, and clinic-admin invitation management (`/platform/*`).                                                                                                                                                                                             |

## Key Engineering Decisions

### 1. Tenant Isolation & Authorization

- Staff `clinicId` is derived strictly from verified JWT claims — never trusted from request bodies or query parameters.
- Public routes resolve clinic context through the approved public `slug`, never an arbitrary tenant ID.
- Schema-level composite foreign keys (`[appointmentId, clinicId]` → `Appointment[id, clinicId]`, etc.) prevent cross-tenant references even if application code regresses.
- Frontend `RoleGuard` and tenant-scoped TanStack Query keys (`['clinic', clinicId, ...]`) are UX and cache-hygiene layers; API authorization remains authoritative.

### 2. Booking Consistency & Post-Commit Side Effects

- All booking mutations follow a single lock order (`clinics FOR SHARE` → `doctors FOR UPDATE`) inside database transactions to avoid deadlocks and race conditions.
- Expired-hold transitions commit before throwing `HoldExpiredError`, preventing accidental rollbacks and keeping conflict handling state-aware.
- External side effects — Brevo email notifications, Agora token signing, and Razorpay API calls — never execute while holding database transactions.

### 3. Idempotent Webhook Reconciliation

- `POST /public/bookings/webhooks/razorpay` mounts `express.raw()` ahead of global `express.json()` so HMAC-SHA256 verification runs against the exact raw request bytes.
- Conflict-safe `PaymentWebhookEvent` claims commit atomically with payment transitions; failed transitions roll back the claim so Razorpay can safely retry.
- Late captures on expired holds are persisted safely and recorded for manual refund review without claiming an automated refund occurred.

### 4. Session, Token & Edge Security

- Access tokens live strictly in browser memory; refresh tokens use `HttpOnly` cookies with rotation and `tokenVersion`-based revocation on logout, password reset, or deactivation.
- Token-bearing public pages (`/reset-password`, `/accept-invite*`, `/consult/[clinicSlug]`) set `Referrer-Policy: no-referrer` and use `credentials: 'omit'`.
- Patient consultation links carry the management token in the URL fragment (`#token=…`), which the client captures into memory once and immediately strips via `window.history.replaceState`.
- Rate limiters use validated `CF-Connecting-IP` extraction with IPv6 normalization (`ipKeyGenerator`) rather than trusting forged `X-Forwarded-For` entries.

### 5. Hosting-Aware Reliability

- Uses Brevo's HTTPS transactional API (port 443) because Render Free blocks outbound SMTP.
- Exposes an authenticated external cleanup endpoint (`POST /internal/maintenance/cleanup`) for stale holds and consultations instead of relying on an in-process cron that pauses when the host sleeps.

## Tech Stack

| Layer            | Technologies                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------- |
| **Monorepo**     | pnpm workspaces                                                                                           |
| **Web**          | Next.js 15 (App Router), React 19, TypeScript 5.9, Tailwind CSS 4, TanStack Query 5, Lucide React, Sonner |
| **API**          | Node.js 22+, Express 4, TypeScript 5.9, Helmet, `express-rate-limit`, `jose`, `bcryptjs`                  |
| **Shared**       | `packages/shared` — Zod 3 contracts and inferred TypeScript types                                         |
| **Database**     | PostgreSQL (Neon), Prisma 7 (`@prisma/adapter-pg`), `btree_gist` exclusion constraints                    |
| **Integrations** | Agora RTC (`agora-token`, `agora-rtc-sdk-ng`), Razorpay (test mode), Brevo HTTPS API                      |
| **Testing & CI** | Vitest, Supertest, Testing Library, GitHub Actions (with PostgreSQL 16 migration replay)                  |

## Repository Structure

```text
apps/
  api/          Express API, services, middleware, Prisma schema & migrations
  web/          Next.js App Router frontend, feature modules, shared UI primitives
packages/
  shared/       Shared Zod schemas and TypeScript contracts
docs/
  SETUP.md      Local setup, deployment, and environment configuration
  LIMITS.md     Free-tier hosting limits and constraints
  architecture/ System architecture and design decisions
  engineering/  Security, testing, and AI-assisted workflow guidelines
```

## Local Development

**Prerequisites:** Node.js `>=22` and `pnpm` (enabled via `corepack enable`, version pinned in `package.json`).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

- Web: http://localhost:3000
- API health check: http://localhost:4000/health

### Scripts

| Command             | Description                                                                       |
| ------------------- | --------------------------------------------------------------------------------- |
| `pnpm dev`          | Runs API and web app concurrently                                                 |
| `pnpm build`        | Builds all workspace packages                                                     |
| `pnpm lint`         | Runs ESLint across the monorepo                                                   |
| `pnpm format`       | Formats files with Prettier                                                       |
| `pnpm format:check` | Verifies formatting (CI gate)                                                     |
| `pnpm typecheck`    | Runs `tsc --noEmit` across all packages                                           |
| `pnpm test`         | Runs unit, route, and web test suites (DB integration suites run when configured) |

## CI & Verification

GitHub Actions (`.github/workflows/ci.yml`) runs two jobs on every pull request and push to `main`:

1. **`check`:** frozen install → `prisma generate` → `format:check` → `lint` → `typecheck` → `test` → `build`.
2. **`migrate-replay`:** spins up a disposable PostgreSQL 16 service container, enables `btree_gist`, runs `prisma migrate deploy` from scratch, and verifies custom SQL constraints (including the INR-aware `payments_valid_amounts` check).

## Known Scope Limits

- Payments operate strictly in **Razorpay test mode**; cancellations on paid bookings flag a refund-review state rather than executing automated refunds.
- Video consultations cover **1:1 audio/video only** — recording, chat, screen sharing, and group calls are out of scope.
- Built as a **portfolio demo on synthetic data** — not intended or certified for real clinical or regulated healthcare use.

## Planned Enhancements

The following capabilities are planned for future iterations and are **not yet implemented**:

- **Platform administration**
  - Suspend or remove a clinic
- **Trust & discovery**
  - Public ratings and reviews

## Documentation

- [Setup and deployment](docs/SETUP.md)
- [Architecture overview](docs/architecture/overview.md)
- [Security guidelines](docs/engineering/security-guidelines.md)
- [Testing strategy](docs/engineering/testing-strategy.md)
- [Free-tier limits](docs/LIMITS.md)

## License

[MIT](LICENSE)
