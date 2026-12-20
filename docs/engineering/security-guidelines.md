# Clivora Security Guidelines

## 1. Security principles

Security must be enforced at the API and database boundaries, not only in the frontend.

- Follow least-privilege access.
- Validate all untrusted input.
- Keep secrets server-side.
- Fail securely when authentication or authorization cannot be established.
- Avoid exposing internal implementation details in API errors.
- Never use real patient information in this portfolio project.

## 2. Authentication

- Staff passwords must be hashed using the existing password service.
- Never store or log plaintext passwords.
- Never return password hashes in API responses.
- Access tokens are short-lived.
- Refresh tokens are stored in HttpOnly cookies.
- Refresh tokens must never be exposed to frontend JavaScript.
- Validate token signatures, issuer, audience, and expiry.
- Refresh tokens include `tokenVersion` and are rejected when missing or mismatched against the current database value.
- Reject inactive or deleted staff accounts.
- Apply rate limiting to login, password-reset, and OTP endpoints (`POST /auth/login`: 10 requests / 15 min, `POST /auth/forgot-password`: 5 requests / 15 min, `POST /auth/reset-password`: 10 requests / 15 min).
- Password-reset tokens are generated with 32 cryptographically random bytes (64 lowercase hex characters), stored only as SHA-256 hashes, expire after one hour, and are single-use inside a database transaction.
- `POST /auth/forgot-password` returns the same generic `202` response for known, unknown, and inactive accounts, including expected email-delivery failures when token cleanup succeeds, to avoid account enumeration. An unexpected token-cleanup failure is surfaced as a generic server error (`500`).
- Completing a password reset increments `tokenVersion` transactionally, invalidating existing refresh tokens; existing access tokens remain valid until their normal 15-minute expiry.
- Protect cookie-authenticated endpoints against cross-site request forgery.

Do not introduce a different authentication mechanism without documenting and reviewing the decision.

## 3. Authorization

- Enforce authorization on every protected API operation.
- Validate the authenticated user's role before performing role-restricted actions.
- Never rely on frontend route guards as the only authorization mechanism.
- Reject unauthorized requests consistently.
- Do not expose sensitive information in authorization errors.

## 4. Multi-tenant isolation

Tenant isolation is one of Clivora's most important security requirements.

- Every clinic-owned resource must be scoped to the correct `clinic_id`.
- Derive authenticated staff tenant context from verified authentication data.
- Never trust a client-supplied `clinic_id` for authorization.
- Resolve public booking tenant context through the clinic's public identifier.
- Scope database queries and mutations to the authorized tenant.
- Check tenant ownership when resolving related records.
- Ensure nested resources cannot be accessed through another clinic's parent resource.

Required regression scenario:

A clinic administrator belonging to Clinic A must not be able to read or modify Clinic B's resources, even when they know the resource ID.

## 5. Input validation

- Validate request bodies, query parameters, and route parameters.
- Prefer shared Zod schemas when contracts are used by both frontend and API.
- Reject unexpected fields where strict validation is appropriate.
- Normalize input where necessary.
- Never assume TypeScript types validate runtime input.
- Avoid constructing raw SQL from untrusted input.

## 6. Database and data integrity

- Preserve foreign-key, unique, check, and exclusion constraints.
- Use transactions for operations that require atomicity.
- Prevent overlapping active appointments using the existing database constraint.
- Account for appointment buffers in booking logic.
- Store appointment timestamps in UTC.
- Apply clinic timezone rules when interpreting local schedules.
- Deactivate records instead of deleting doctors, services, or branches where required by the product design.

Do not bypass database constraints to make application operations succeed.

## 7. Secrets and environment variables

- Never commit `.env` files or real credentials.
- Keep `.env.example` limited to variable names and safe placeholders.
- Never expose private secrets through `NEXT_PUBLIC_` variables.
- Do not include tokens, passwords, or credentials in logs.
- Development email logs redact recipient email addresses, text and HTML message bodies, reset URLs, and tokens across all email types.
- Clivora intentionally uses one shared hosted environment for this portfolio demo (there is no separate staging or production infrastructure). Treat any operation against the shared hosted database as potentially affecting the live demo, and never run destructive database operations or unapproved migrations. Real production deployments should separate credentials and environments.
- Rotate credentials if they are accidentally exposed.

## 8. API and browser security

- Configure CORS for explicitly allowed frontend origins.
- Do not treat CORS as a replacement for authentication, authorization, or CSRF protection.
- Use secure cookie attributes appropriate to the environment.
- Apply request size limits.
- Return safe error messages.
- Avoid exposing stack traces or database details to clients.
- Use HTTPS for deployed environments.

## 9. External integrations

- Call email, payment, and video providers through server-side code.
- Keep provider credentials out of browser bundles.
- Use test-mode payment credentials for demonstrations.
- Do not process real payments or real patient data in this portfolio project.
- Validate provider callbacks and webhook signatures before trusting their contents.

## 10. Security review checklist

Before requesting review for a security-sensitive change:

- [ ] Authentication is required where appropriate.
- [ ] Role authorization is enforced by the API.
- [ ] Tenant ownership is checked.
- [ ] All untrusted inputs are validated.
- [ ] Sensitive values are not returned or logged.
- [ ] Database constraints and transactions are preserved.
- [ ] Relevant negative and cross-tenant tests pass.
- [ ] No secrets or real patient data were added.
- [ ] External integrations are accessed securely.

## 11. Security issue handling

If a security issue is discovered:

1. Stop and assess the affected functionality.
2. Identify the root cause and potential impact.
3. Add a regression test where practical.
4. Implement the smallest safe correction.
5. Review related authorization and tenant boundaries.
6. Report remaining risks clearly.

Never silently weaken a security control to make a feature work.
