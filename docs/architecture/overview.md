\# Clivora Architecture Overview

\## 1. Product context

Clivora is a multi-tenant clinic appointment booking and video-consultation platform for independent clinics.

The product has three staff roles:

\- `platform\_admin`: manages the platform and onboards clinics.

\- `clinic\_admin`: manages a clinic's branches, services, doctors, and operations.

\- `doctor`: manages availability and appointments.

Patients book as guests. They do not need staff accounts.

This is a portfolio project using fake data only. It must not be used to store or process real patient information.

\## 2. Monorepo structure

The repository is a pnpm workspace:

```text

apps/

&#x20; api/          Express API

&#x20; web/          Next.js frontend

packages/

&#x20; shared/       Shared Zod schemas and TypeScript types

```

\### Application responsibilities

\*\*`apps/web`\*\*

\- Provides the browser-based experience.

\- Uses Next.js App Router, React, TypeScript, and Tailwind CSS.

\- Owns page composition, navigation, forms, and presentation.

\- Calls the API for application data and authenticated operations.

\- Must not be treated as a security boundary.

\*\*`apps/api`\*\*

\- Owns business operations and server-side authorization.

\- Validates incoming requests.

\- Enforces role permissions and clinic tenant boundaries.

\- Coordinates database operations and integrations.

\- Returns safe response data without exposing secrets or private credentials.

\*\*`packages/shared`\*\*

\- Contains contracts that genuinely need to be shared between applications.

\- Uses Zod for runtime validation and inferred TypeScript types.

\- Must not contain browser-specific UI or server-only implementation details.

\## 3. Backend architecture

The API uses Express and TypeScript.

Keep responsibilities separated where it improves clarity and testability:

\- Routes handle HTTP endpoints and request/response concerns.

\- Middleware handles cross-cutting concerns such as authentication and authorization.

\- Services contain reusable business operations.

\- Database access uses the existing Prisma setup.

\- Shared request contracts live in `packages/shared` when used by multiple apps.

Do not introduce additional architectural layers merely to follow a pattern. A small feature should remain small.

\### Tenant isolation

Tenant isolation is a security requirement, not an optional query convention.

\- Every clinic-owned record must be accessed within the appropriate `clinic\_id` boundary.

\- Authenticated staff clinic context comes from verified authentication data.

\- Never trust a clinic ID supplied by a staff client as proof of authorization.

\- Public booking flows resolve clinic context through the approved public clinic identifier.

\- API authorization must be enforced even if the frontend hides restricted UI.

\### Database

\- PostgreSQL is the source of persisted application data.

\- Prisma manages the schema and migrations.

\- Custom SQL constraints are part of the database design and must be preserved.

\- Appointment timestamps are stored in UTC.

\- Clinic-local time is applied when interpreting availability and schedules.

\- Database transactions and constraints protect booking consistency.

\## 4. Frontend architecture

The frontend currently starts with a small Next.js App Router application. Its architecture will evolve as actual features are implemented.

The intended direction is feature-oriented organization:

```text

apps/web/

&#x20; app/

&#x20;   (auth)/

&#x20;   (platform)/

&#x20;   (clinic)/

&#x20;   (doctor)/

&#x20;   layout.tsx

&#x20;   globals.css



&#x20; components/

&#x20;   ui/

&#x20;   layout/

&#x20;   shared/



&#x20; features/

&#x20;   auth/

&#x20;   clinics/

&#x20;   doctors/

&#x20;   services/

&#x20;   appointments/



&#x20; lib/

&#x20;   api/

&#x20;   config/

&#x20;   utils/



&#x20; providers/

```

This is a target structure, not a requirement to create every directory immediately.

\### Frontend boundaries

\- `app/` owns routes, layouts, and page composition.

\- `features/` owns feature-specific components, hooks, schemas, and logic.

\- `components/ui/` contains reusable low-level UI primitives.

\- `components/layout/` contains reusable application layout elements.

\- `components/shared/` contains cross-feature components that are not feature-specific.

\- `lib/` contains genuinely shared infrastructure and utilities.

\- `providers/` contains application-level React providers.

Keep a component inside its feature until there is a real need to share it. Do not move code into generic shared folders prematurely.

\### UI and design system

The visual direction is modern clinical SaaS: calm, trustworthy, professional, and easy to use.

\- Use Tailwind CSS for styling.

\- Use CSS custom properties for shared design tokens.

\- Adopt shadcn/ui selectively where its accessible primitives are useful.

\- Keep visual patterns consistent across staff portals.

\- Prefer accessible semantic HTML and keyboard-operable interactions.

\- Support mobile layouts, including a 375px viewport.

\- Provide clear loading, empty, error, and success states.

Do not install a large UI library or create a custom design-system framework without a demonstrated need.

\## 5. Authentication boundaries

Authentication and authorization are distinct responsibilities.

\- Authentication establishes the identity of a staff user.

\- Authorization determines which actions that identity may perform.

\- The API is authoritative for role and tenant permissions.

\- Frontend route protection improves user experience but does not replace API authorization.

\- Passwords must be hashed; password hashes must never appear in API responses.

\- Refresh tokens must not be exposed to frontend JavaScript.

Do not assume frontend authentication providers, role layouts, or protected routes exist until implemented and verified.

\## 6. Integrations

External integrations are accessed through focused server-side boundaries.

Planned integrations include:

\- Brevo for transactional email.

\- Razorpay in test mode for payment demonstrations.

\- Agora for video consultations.

Keep credentials server-side. Never expose private integration credentials through frontend environment variables or browser code.

\## 7. Testing architecture

\- Shared package: test shared schemas and utilities.

\- API: test routes, middleware, services, authorization, and database-sensitive behavior at the appropriate level.

\- Web: test user-visible behavior and important feature logic.

\- Cross-cutting security requirements need explicit regression tests.

The repository's CI workflow is the common verification gate. See `docs/engineering/testing-strategy.md`.

\## 8. Architecture evolution

Architecture should evolve in response to implemented features.

Before introducing a new layer, dependency, or repository-wide convention:

1\. Identify the concrete problem.

2\. Inspect existing patterns.

3\. Explain the proposed trade-off.

4\. Prefer the smallest maintainable change.

5\. Document important decisions when they affect future work.

Do not implement future-phase functionality early merely because its intended architecture is documented here.
