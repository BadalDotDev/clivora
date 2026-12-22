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
    (platform)/
      layout.tsx
      platform/page.tsx
    (clinic)/
      layout.tsx
      clinic/page.tsx
    (doctor)/
      layout.tsx
      doctor/page.tsx
    layout.tsx
    globals.css
    page.tsx

  components/
    ui/          Button, Input, Alert primitives
    layout/      WorkspaceShell (authenticated portal shell)

  features/
    auth/        Session store, auth service, hooks, role routes, LoginForm, RoleGuard, SignOutButton
    health/      API health service

  lib/
    api/         Fetch wrapper with Bearer auth and single 401 refresh retry
    config/      Validated public environment configuration

  providers/
    auth-provider.tsx
```

Clinic management, booking, payment, and video feature modules have not been implemented yet.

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

Note: Password-reset, forgot-password, and doctor invitation acceptance UI pages are not yet implemented in `apps/web`, and end-to-end manual browser QA against the live API is pending.

## 6. Integrations

External integrations are accessed through focused server-side boundaries.

Planned integrations include:

- Brevo HTTPS transactional email API (over port 443, used instead of SMTP because Render Free blocks outbound SMTP ports).
- Razorpay in test mode for payment demonstrations.
- Agora for video consultations.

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
