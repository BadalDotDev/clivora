# Clivora Testing Strategy

## 1. Purpose

Testing protects application behavior, security boundaries, and data integrity.

Every meaningful feature should include tests appropriate to its risk and complexity.

Tests should verify observable behavior rather than implementation details wherever practical.

## 2. Testing principles

- Test important business rules and user-visible behavior.
- Cover successful operations and expected failure cases.
- Test authorization at the API boundary.
- Treat tenant isolation as a mandatory security requirement.
- Keep tests deterministic and independent.
- Avoid unnecessary mocks when a real unit or integration test is practical.
- Never weaken or remove an existing test merely to make a change pass.
- Keep test setup understandable and reusable.

## 3. Test levels

### Unit tests

Use unit tests for isolated logic that can be tested without external services.

Examples:

- Zod schema validation.
- Password validation and utility functions.
- JWT creation and verification.
- Availability and appointment slot calculations.
- Date and timezone conversions.
- Business-rule calculations.

Unit tests should be fast and deterministic.

### API integration tests

Use API integration tests to verify HTTP behavior and interactions between routes, middleware, services, and persistence boundaries.

Examples:

- Login and refresh-token flows.
- Request validation and error responses.
- Authentication middleware.
- Role-based authorization.
- Clinic tenant isolation.
- Appointment creation and cancellation.
- Rate limiting.

Use Supertest for HTTP-level API tests where appropriate.

Mock external services such as email providers and video platforms. Do not make real external requests during normal automated tests.

### Database tests

Database-sensitive behavior requires particular attention.

Examples:

- Prisma queries and relationships.
- Clinic ownership boundaries.
- Transaction behavior.
- Unique and foreign-key constraints.
- Appointment overlap prevention.
- Concurrent booking attempts.

Use an isolated test database when a test needs real PostgreSQL behavior.

Do not rely exclusively on mocked Prisma calls for database constraints or transaction guarantees.

### Frontend tests

Test meaningful user interactions and rendered behavior.

Examples:

- Form validation and submission.
- Loading, success, empty, and error states.
- Navigation and role-dependent presentation.
- Authentication state transitions.
- Accessible interaction behavior.

Prefer tests that interact with components as users would rather than asserting internal React implementation details.

## 4. Security test requirements

Security-sensitive features must include regression tests.

At minimum, cover:

- Unauthenticated requests to protected endpoints.
- Users attempting actions outside their assigned role.
- Clinic A staff attempting to access Clinic B resources.
- Inactive or deleted staff accounts.
- Invalid, expired, and incorrectly signed tokens.
- Invalid request payloads and unexpected fields.
- Login and OTP rate limits where applicable.

Frontend route protection is not a substitute for API authorization tests.

## 5. Feature testing checklist

Before considering a feature ready for review, check the applicable items:

- [ ] Expected successful behavior is tested.
- [ ] Invalid input is tested.
- [ ] Failure and error responses are tested.
- [ ] Authentication and authorization are tested.
- [ ] Tenant boundaries are tested where applicable.
- [ ] Edge cases and boundary conditions are covered.
- [ ] Existing tests continue to pass.
- [ ] No test depends on real external services or production data.

Not every feature needs every test category. Apply the checklist according to the feature's actual responsibilities and risks.

## 6. Local verification

Run repository checks from the project root:

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## 7. Continuous integration

GitHub Actions runs the repository verification workflow defined in `.github/workflows/ci.yml`.

The workflow runs on pull requests and pushes to `main`.

It performs:

1. Dependency installation using the frozen pnpm lockfile.
2. Prisma Client generation.
3. Prettier formatting check.
4. ESLint.
5. TypeScript type checking.
6. Automated tests.
7. Production builds for the web and API applications.

A pull request should pass the applicable CI checks before it is merged.

CI uses placeholder configuration values where required. It must not depend on production secrets or real patient data.

The CI workflow verifies code; it does not grant permission to merge or deploy.
