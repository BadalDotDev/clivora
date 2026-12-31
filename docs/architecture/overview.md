# Clivora Architecture Overview

## 1. Product context

Clivora is a multi-tenant clinic appointment booking and video-consultation platform for independent clinics.

The product has three staff roles:

- `platform_admin`: manages the platform and onboards clinics.
- `clinic_admin`: manages a clinic's branches, services, doctors, and operations.
- `doctor`: manages availability and appointments.

Patients book as guests. They do not need staff accounts.

This is a portfolio project using fake data only. It must not be used to store or process real patient information.

## 2. Monorepo structure

The repository is a pnpm workspace:

```text
apps/
  api/          Express API
  web/          Next.js frontend

packages/
  shared/       Shared Zod schemas and TypeScript types
```

### Application responsibilities

**`apps/web`**

- Provides the browser-based experience.
- Uses Next.js App Router, React, TypeScript, and Tailwind CSS.
- Owns page composition, navigation, forms, and presentation.
- Calls the API for application data and authenticated operations.
- Must not be treated as a security boundary.

**`apps/api`**

- Owns business operations and server-side authorization.
- Validates incoming requests.
- Enforces role permissions and clinic tenant boundaries.
- Coordinates database operations and integrations.
- Returns safe response data without exposing secrets or private credentials.

**`packages/shared`**

- Contains contracts that genuinely need to be shared between applications.
- Uses Zod for runtime validation and inferred TypeScript types.
- Must not contain browser-specific UI or server-only implementation details.

## 3. Backend architecture

The API uses Express and TypeScript.

Keep responsibilities separated where it improves clarity and testability:

- Routes handle HTTP endpoints and request/response concerns.
- Middleware handles cross-cutting concerns such as authentication and authorization.
- Services contain reusable business operations.
- Database access uses the existing Prisma setup.
- Shared request contracts live in `packages/shared` when used by multiple apps.

Do not introduce additional architectural layers merely to follow a pattern. A small feature should remain small.

### Tenant isolation

Tenant isolation is a security requirement, not an optional query convention.

- Every clinic-owned record must be accessed within the appropriate `clinic_id` boundary.
- Authenticated staff clinic context comes from verified authentication data.
- Never trust a clinic ID supplied by a staff client as proof of authorization.
- Public booking flows resolve clinic context through the approved public clinic identifier.
- API authorization must be enforced even if the frontend hides restricted UI.

### Database

- PostgreSQL is the source of persisted application data.
- Prisma manages the schema and migrations.
- Custom SQL constraints are part of the database design and must be preserved.
- Appointment timestamps are stored in UTC.
- Clinic-local time is applied when interpreting availability and schedules.
- Database transactions and constraints protect booking consistency.

## 4. Frontend architecture

The frontend is a Next.js App Router application organized by feature and responsibility:

```text
apps/web/
  app/
    (auth)/
      layout.tsx
      login/page.tsx
      forgot-password/page.tsx
      reset-password/page.tsx
      accept-invite/
        page.tsx
        clinic-admin/page.tsx
    (platform)/
      layout.tsx
      platform/
        page.tsx
        clinics/page.tsx
    (clinic)/
      layout.tsx
      clinic/
        page.tsx
        branches/page.tsx
        services/page.tsx
        doctors/page.tsx
        settings/page.tsx
    (doctor)/
      layout.tsx
      doctor/page.tsx
    layout.tsx
    globals.css
    page.tsx

  components/
    ui/                 Button, Input, Select, Alert primitives
    layout/
      workspace-shell/  Decomposed authenticated portal shell, sidebar, mobile drawer, nav config

  features/
    auth/               Session store, auth/password-reset services, hooks, role routes, forms, RoleGuard
    clinics/            Platform clinic management (services, query keys, hooks, workspace, list, form, invite panel)
    branches/           Clinic admin branch management (services, query keys, hooks, workspace, list, form)
    services/           Clinic admin service management (services, query keys, hooks, utils, workspace, list, form)
    doctors/            Clinic admin doctor management (services, query keys, hooks, utils, workspace, list, profile/assignment panels)
    clinic-settings/    Clinic admin self-service clinic settings (services, query keys, hooks, utils, workspace, form)
    invites/            Staff invitation creation (authenticated) and public acceptance flows (credentials omitted)
    health/             API health service

  lib/
    api/                Fetch wrapper with Bearer auth and single 401 refresh retry
    config/             Validated public environment configuration
    query/              TanStack Query client factory and retry policy

  providers/
    app-providers.tsx   Client QueryClientProvider + AuthProvider composition
    auth-provider.tsx   Authenticated session state with optional onSessionReset hook
```

Pending invitation listing and revocation have not been implemented yet. Guest booking, appointment management, Razorpay test-mode payments, and Agora video consultations are implemented.

### State management and server-state conventions

- **Server state:** Managed with `@tanstack/react-query`, configured once per browser instance via `createQueryClient()` inside `AppProviders` (`apps/web/providers/app-providers.tsx`). Defaults: `staleTime: 30_000`, `gcTime: 5 * 60_000`, `refetchOnWindowFocus: false`, mutations never auto-retry, and queries retry transient network / `5xx` errors at most once (never `4xx` or `AbortError`, avoiding duplicate retries alongside the API client's single 401 refresh retry).
- **Local UI state:** Managed with React component state (panels, edit targets, form drafts, inline banners). No separate global client-state library (such as Zustand) is used.
- **Session state:** Owned by `AuthProvider`. `AuthProvider` stays independent of TanStack Query and accepts an optional `onSessionReset` callback that `AppProviders` wires to `queryClient.cancelQueries()` and `queryClient.clear()`. It fires synchronously on `login` (before committing the new session), `logout`, `expired` (unrecoverable 401), `unauthenticated` restoration, and when a restored session changes user, role, or `clinicId`.
- **Services:** Pure async functions (`features/*/services/`) own HTTP communication, optional `AbortSignal` forwarding, Zod response validation, and API error-code mapping. They accept an injected `authenticatedRequest` rather than importing React context or `sessionStore`.
- **Query keys and tenant isolation:** Centralize keys in `features/*/queries/*-keys.ts`. Platform-wide keys use `['platform', ...]`; clinic-owned keys must include the authenticated `clinicId` (`['clinic', clinicId, ...]`) and gate hooks with `enabled` checks. Query keys and `enabled` checks are cache-hygiene controls only; API authorization remains authoritative.
- **Mutation invalidation:** Update cached lists with the authoritative returned entity via `setQueryData` when preserving a successful save matters, and call `invalidateQueries` on the relevant key prefix so server ordering stays authoritative. When a follow-up refetch fails after a successful mutation, keep the saved record visible and surface a separate refresh warning.
- **Feature-first organization:** Keep shared Zod schemas in `packages/shared`, reusable primitives in `components/ui/`, layout chrome in `components/layout/`, and feature-specific services, query keys, hooks, utils, and components together inside `features/<feature>/`. Prefer cohesive components (reviewing files past ~200–250 lines) and avoid generic CRUD abstractions.

### Frontend boundaries

- `app/` owns routes, layouts, and page composition.
- `features/` owns feature-specific components, hooks, schemas, and logic.
- `components/ui/` contains reusable low-level UI primitives.
- `components/layout/` contains reusable application layout elements.
- `components/shared/` contains cross-feature components that are not feature-specific.
- `lib/` contains genuinely shared infrastructure and utilities.
- `providers/` contains application-level React providers.

Keep a component inside its feature until there is a real need to share it. Do not move code into generic shared folders prematurely.

### UI and design system

The visual direction is modern clinical SaaS: calm, trustworthy, professional, and easy to use.

- Use Tailwind CSS for styling.
- Use CSS custom properties for shared design tokens.
- Adopt shadcn/ui selectively where its accessible primitives are useful.
- Keep visual patterns consistent across staff portals.
- Prefer accessible semantic HTML and keyboard-operable interactions.
- Support mobile layouts, including a 375px viewport.
- Provide clear loading, empty, error, and success states.

Do not install a large UI library or create a custom design-system framework without a demonstrated need.

## 5. Authentication boundaries

Authentication and authorization are distinct responsibilities.

- Authentication establishes the identity of a staff user.
- Authorization determines which actions that identity may perform.
- The API is authoritative for role and tenant permissions.
- Passwords must be hashed; password hashes must never appear in API responses.
- Access tokens are stored strictly in browser module memory (`sessionStore`), never in `localStorage` or `sessionStorage`.
- Refresh tokens are stored in HttpOnly cookies (`credentials: 'include'`) and are never exposed to frontend JavaScript.
- `AuthProvider` restores sessions on startup using `POST /auth/refresh` followed by `GET /auth/me`, with single-flight refresh coordination, monotonic session versioning, and a single 401 retry on authenticated requests.
- `RoleGuard` wraps `/platform`, `/clinic`, and `/doctor` as a **UX-only** control (handling loading, unauthenticated/logged-out/expired redirects to `/login`, retryable restoration errors, and wrong-role `Access restricted` views). Protected workspace content and chrome only render after authentication and role checks succeed.
- Frontend guards do not replace API authorization or database tenant isolation.

Note: Forgot-password (`/forgot-password`), reset-password (`/reset-password`), and public invitation acceptance (`/accept-invite`, `/accept-invite/clinic-admin`) UI pages are implemented in `apps/web`. Token-bearing routes set `Referrer-Policy: no-referrer` in `apps/web/next.config.ts`, validate single tokens on the server with shared schemas (`resetTokenSchema`, `inviteTokenSchema`), and submit with `credentials: 'omit'` and no Authorization header or refresh retry. Authenticated invitation creation endpoints (`POST /invites/doctors`, `POST /invites/clinic-admins`) enforce per authenticated user rate limiting (15 requests per 15 minutes). End-to-end manual browser QA against the live API is pending.

## 6. Integrations

### Video consultations (Agora RTC)

Virtual consultations link 1:1 with appointments via the `video_consultations` table (`@@unique([appointmentId])`, composite FK `[appointmentId, clinicId] -> Appointment[id, clinicId]`, opaque random `channelName`, and status `scheduled | live | ended | cancelled`).

- **Token signing & lock safety:** The API signs short-lived Agora RTC tokens locally using `agora-token` strictly **after** the DB transaction commits. Transactions follow the global lock order (`clinics FOR SHARE -> doctors FOR UPDATE`) and update `doctorJoinedAt` / `patientJoinedAt` conditionally so concurrent joins never overwrite each other.
- **Join window & TTL:** Participants may join during `[startsAt - 15m, endsAt + 30m]`. Token TTL equals `min(3600s, windowClosesAt - now)` and joins are rejected when fewer than `30s` remain. Fixed UIDs (`doctor = 1`, `patient = 2`) pair with a client-side `BroadcastChannel` tab guard and `UID_BANNED` handling.
- **Doctor routes (`/doctor`):** `GET /appointments/:id/video`, `POST /appointments/:id/video/join` (rate-limited), and `POST /appointments/:id/video/end` (records `video.ended_by_doctor` audit log). Cross-doctor and cross-clinic requests return `404`.
- **Guest patient routes (`/public/bookings/video`):** `POST /status`, `POST /join` (using `clinicSlug` + `manageToken` in the JSON body, never in query params), `POST /recovery/request` (always returns `202` with zero enumeration), and `POST /recovery/verify` (reuses `email_otps` with `purpose: 'video_recovery'`; mints short-lived join credentials only and never returns or regenerates `manageToken`).
- **Frontend token isolation:** `BookingConfirmationView` shows a fragment link card (`/consult/<clinicSlug>#token=<manageToken>`) only for virtual appointments with an in-memory `manageToken`; the raw token is never emailed or printed in visible text. `/consult/[clinicSlug]` reads the fragment once into React state, strips it immediately with `window.history.replaceState`, sets `Referrer-Policy: no-referrer`, and sends `credentials: 'omit'`.
- **Lifecycle sync:** Appointment cancellations (`booking-cancel`, clinic admin cancel, time-off/closure cancel) transition non-terminal consultations to `cancelled`; completion/no-show and the maintenance cleanup job (`endsAt + 30m`) transition non-terminal consultations to `ended`. Rescheduling preserves the existing `scheduled` consultation row and recomputes the join window dynamically.
- **Out of scope:** Recording, text chat, screen sharing, and multi-party group calls.

### Post-consultation, prescriptions & patient history

- **Models:** `ConsultationNote`, `Prescription` (`draft | published`, immutable once published), `AppointmentFeedback` (1–5 star rating, single submission per completed visit), and `HistoryOtp` (dedicated HMAC-hashed OTP store scoped to `(clinicId, email)`). All appointment-owned records enforce composite tenant foreign keys (`[appointmentId, clinicId] -> Appointment[id, clinicId]`).
- **Doctor routes (`/doctor/appointments/:id`):** `GET /post-consultation`, `PUT /note`, `PUT /prescription`, `POST /prescription/publish` (atomic conditional transition + `prescription.published` audit log + best-effort post-commit patient email), and `GET /prescription/pdf` (server-streamed A4 PDF via `pdfkit`).
- **Guest patient routes (`/public/bookings`):** `POST /manage/post-consultation` (published prescriptions only), `POST /manage/prescription/pdf` (published only), `POST /manage/feedback`, `POST /history/request` (non-enumerating), and `POST /history/verify` (atomic consumption, max 5 attempts, clinic-scoped history with follow-up prefill metadata).
- **Frontend flows:** Clinic directory search & city filtering (`/book`), follow-up query prefill validated against loaded clinic catalogs (`/book/[clinicSlug]`), doctor notes/prescription editor inside the appointment detail drawer, and `/manage` tabs for visit summaries, PDF downloads, ratings, and OTP-verified appointment history.

External integrations include:

- Brevo HTTPS transactional email API (over port 443, used instead of SMTP because Render Free blocks outbound SMTP ports).
- Razorpay in test mode for payment demonstrations (including webhook reconciliation).
- Agora RTC for 1:1 virtual video consultations (`AGORA_APP_ID` / `AGORA_APP_CERTIFICATE` kept strictly server-side; certificate never sent to the browser).

Keep credentials server-side. Never expose private integration credentials through frontend environment variables or browser code.

## 7. Testing architecture

- Shared package: test shared schemas and utilities.
- API: test routes, middleware, services, authorization, and database-sensitive behavior at the appropriate level.
- Web: test user-visible behavior and important feature logic.
- Cross-cutting security requirements need explicit regression tests.

The repository's CI workflow is the common verification gate. See `docs/engineering/testing-strategy.md`.

## 8. Architecture evolution

Architecture should evolve in response to implemented features.

Before introducing a new layer, dependency, or repository-wide convention:

1. Identify the concrete problem.
2. Inspect existing patterns.
3. Explain the proposed trade-off.
4. Prefer the smallest maintainable change.
5. Document important decisions when they affect future work.

Do not implement future-phase functionality early merely because its intended architecture is documented here.
