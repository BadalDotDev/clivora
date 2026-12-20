# Clivora — Agent Instructions

## 1. Project context

Clivora is a portfolio project for a multi-tenant clinic appointment booking and
video-consultation platform.

- Patients book appointments as guests; they do not need accounts.
- Staff roles are `platform_admin`, `clinic_admin`, and `doctor`.
- The project uses fake data only. Never use real patient or medical information.
- Do not present this project as production-ready for real clinical use.

Read `README.md`, `docs/SETUP.md`, and `docs/LIMITS.md` for repository and setup
context. The approved product requirements and phase exit criteria are maintained
separately by the project owner. Do not invent or silently change product scope.

## 2. Technology stack

Use the existing stack unless an explicitly approved decision changes it:

- Monorepo: pnpm workspaces
- Web: Next.js App Router, React, TypeScript, Tailwind CSS
- API: Node.js, Express, TypeScript
- Shared contracts: `packages/shared`, using Zod
- Database: PostgreSQL, Neon, Prisma
- Tests: Vitest; API integration tests use Supertest
- CI: GitHub Actions

Before adding a dependency, explain why the existing stack cannot reasonably
solve the problem. Prefer a small, maintainable solution over unnecessary
abstractions or infrastructure.

## 3. Repository boundaries

- `apps/web`: frontend application.
- `apps/api`: backend API.
- `packages/shared`: contracts and schemas shared by web and API.
- `docs`: maintained project and engineering documentation.

Keep code close to the feature or responsibility it serves. Avoid speculative
folders, generic frameworks, premature abstractions, and duplicated logic.

Do not move files or restructure existing modules without a concrete benefit
and an approved scope.

## 4. Engineering principles

- TypeScript strictness is intentional. Do not bypass it with `any`, unsafe
  assertions, or disabled checks unless there is a documented reason.
- Validate untrusted input at system boundaries.
- Reuse shared Zod schemas where the same contract is used by web and API.
- Keep business logic separate from transport and presentation concerns when
  doing so improves testability.
- Handle loading, success, empty, and error states in user-facing flows.
- Build accessible, responsive interfaces. Support narrow mobile screens.
- Keep UI patterns consistent. Use shadcn/ui selectively when it fits the
  existing design system; do not install an entire component library by default.
- Prefer explicit, readable code over clever or overly generic implementations.
- Update documentation when behavior, setup, architecture, or decisions change.

### Documentation ownership and maintenance

Documentation must describe the current, implemented state of the repository.

Use these ownership boundaries:

- `README.md`: project overview and entry point for developers.
- `docs/SETUP.md`: local development setup, environment variables, and external services.
- `docs/LIMITS.md`: demo limitations, exclusions, and known constraints.
- `docs/architecture/overview.md`: current system architecture, application boundaries, data flow, and important technical decisions.
- `docs/engineering/ai-assisted-development.md`: AI-assisted development workflow and agent conventions.
- `docs/engineering/security-guidelines.md`: security requirements and security-sensitive implementation practices.
- `docs/engineering/testing-strategy.md`: testing levels, tools, and verification expectations.
- `AGENTS.md`: repository-wide instructions that apply to all AI coding agents.
- `.agents/skills/`: reusable, task-specific workflows for AI agents.

When implementing a feature or changing existing behavior:

1. Assess which documentation files are affected before implementation.
2. Update existing documentation when the implementation changes something those documents describe.
3. Update setup documentation when environment variables, dependencies, external services, or local development steps change.
4. Update architecture documentation when application boundaries, data flow, integrations, or important technical decisions change.
5. Update security and testing documentation when reusable security or testing practices change.
6. Update AI instructions or skills only when a reusable agent workflow or repository-wide convention changes.
7. Verify every documentation change against the implemented code and actual configuration.

Do not:

- Duplicate information across documents without a clear reason.
- Create a new document for every feature.
- Document planned behavior as if it were implemented.
- Change owner-controlled product requirements, phase exit criteria, or project scope without explicit approval.
- Add one-off implementation details to permanent agent instructions.

If no documentation change is needed, record that decision in the pull request description and briefly explain why.

## 5. Security and data invariants

These are mandatory:

- Never commit secrets, real credentials, tokens, or `.env` files.
- Never log passwords, access tokens, refresh tokens, OTPs, or sensitive data.
- Never trust frontend authorization or client-supplied role/tenant identifiers.
- Staff clinic context must come from verified authentication claims, not from
  request bodies or query parameters.
- Every clinic-owned database query must enforce the appropriate `clinic_id`
  boundary.
- Public routes must resolve clinic context through the approved public clinic
  identifier, not an arbitrary client-supplied tenant ID.
- Validate role permissions on the API, even when the frontend hides an action.
- Preserve appointment overlap and booking concurrency protections.
- Use parameterized database access through the existing data layer.
- Do not introduce real patient data or real payment processing.

Treat security-sensitive changes as requiring focused tests and explicit review.

## 6. API and database conventions

- Keep API routes, services, middleware, and database access in their existing
  responsibility boundaries.
- Validate request data before using it.
- Return safe response objects; never expose password hashes or private tokens.
- Keep database schema changes in Prisma migrations.
- Preserve custom SQL constraints and indexes when modifying migrations.
- Consider tenant isolation, concurrent requests, and transaction boundaries
  when changing database-backed behavior.
- Store and compare appointment timestamps in UTC; apply clinic time zones at
  the appropriate business-logic boundary.

Do not edit generated Prisma Client output by hand.

## 7. Frontend conventions

- Use the Next.js App Router conventions already present in `apps/web`.
- Keep server and client components intentional; add `'use client'` only where
  client-side behavior is required.
- Keep feature-specific UI and logic together as the frontend architecture
  evolves.
- Reuse shared API contracts rather than duplicating request and response types.
- Centralize cross-cutting API behavior when an actual use case justifies it.
- Do not put secrets in `NEXT_PUBLIC_*` variables.
- Make forms accessible, provide useful validation feedback, and prevent
  accidental duplicate submissions where relevant.

Do not assume frontend authentication or role-protected layouts exist until
they have actually been implemented and tested.

## 8. Tests and verification

Add or update tests for changed behavior. Cover relevant success cases, failure
cases, validation, authorization, and tenant boundaries.

Use the repository scripts as the standard verification baseline:

- `pnpm format:check`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`

Run focused tests while developing, then run the full applicable checks before
requesting review. Do not claim a check passed unless it was actually run.

Do not delete, skip, weaken, or rewrite a test merely to make CI pass. If a test
is incorrect, explain why and make the smallest justified correction.

## 9. Git and pull-request workflow

- Do not work directly on `main`.
- Start work on a focused feature or chore branch based on the latest `main`.
- Keep changes scoped to the agreed task.
- Inspect the complete diff and Git status before staging.
- Do not commit until implementation, required checks, and review are complete.
- Use clear, conventional commit messages.
- Push the branch and open a pull request.
- Do not merge pull requests, change branch protection, or deploy without
  explicit human approval.
- Never force-push or discard user changes without explicit approval.

Before staging, check for local-only files and personal planning documents.
Do not add those files to a commit unless the project owner explicitly approves.

## 10. AI agent behavior

Work incrementally. For non-trivial tasks:

1. Inspect relevant files and existing patterns.
2. Summarize the intended change and identify risks.
3. Implement only the agreed scope.
4. Add or update tests and documentation where appropriate.
5. Run and report verification commands and their actual results.
6. Review the final diff for correctness, security, scope, and accidental files.
7. Stop before commit, push, merge, or deployment unless explicitly authorized.

Ask one focused question when a decision blocks safe progress. Do not guess
missing requirements, claim unverified results, or silently expand scope.

Report changed files, checks run, results, and remaining risks at each
meaningful completion checkpoint.
