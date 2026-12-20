---
name: implement-feature
description: Safely implement a Clivora feature using the project's architecture, security requirements, tests, and pull-request workflow. Use when planning or implementing a feature or a meaningful code change.
---

# Implement a Clivora Feature

Use this workflow for non-trivial feature development and meaningful changes.

## 1. Understand the task

Before changing code:

- Read the root `AGENTS.md`.
- Read relevant architecture and engineering documentation.
- Inspect the existing implementation, related tests, and repository structure.
- Check the current Git branch and working-tree status.
- Identify affected applications, shared contracts, database models, and integrations.
- Identify security, tenant-isolation, compatibility, and migration risks.

Do not assume a feature or infrastructure already exists. Verify it in the repository.

## 2. Plan the change

Before implementation, summarize:

- The intended behavior.
- Files and modules likely to change.
- Existing patterns that should be reused.
- Tests required.
- Security and data-integrity considerations.
- Any decisions that need human approval.

Keep the change within the agreed scope. Ask one focused question if a missing decision blocks safe progress.

## 3. Assess documentation impact

Before implementation, identify which documentation files may be affected.

Use the documentation ownership rules in `AGENTS.md` to guide this assessment.

Consider:

- Architecture changes → `docs/architecture/overview.md`
- Environment variables, dependencies, or service setup → `docs/SETUP.md`
- Demo limitations or scope changes → `docs/LIMITS.md`
- Security practices → `docs/engineering/security-guidelines.md`
- Testing conventions → `docs/engineering/testing-strategy.md`
- AI agent workflows or reusable conventions → `docs/engineering/ai-assisted-development.md`, `AGENTS.md`, or `.agents/skills/`

Update only the documents affected by the actual implementation. Verify documentation against the code and configuration.

If no documentation update is needed, record the reason in the PR description.

Do not modify owner-controlled product requirements or phase exit criteria without explicit approval.

## 4. Implement incrementally

- Follow the existing architecture and coding conventions.
- Prefer the smallest maintainable implementation.
- Reuse shared Zod schemas when contracts are shared between applications.
- Keep business logic separate from HTTP and UI concerns where useful.
- Enforce authorization and tenant isolation on the API.
- Never trust frontend checks as a security boundary.
- Handle loading, success, empty, and error states in user-facing flows.
- Build accessible and responsive interfaces.
- Avoid unnecessary dependencies, abstractions, and unrelated refactoring.
- Update relevant documentation when behavior or architecture changes.

## 5. Test the behavior

Add or update tests appropriate to the change.

Consider:

- Successful behavior.
- Invalid input and validation failures.
- Authentication and authorization failures.
- Cross-tenant access attempts.
- Database constraints and transaction behavior.
- Error handling and edge cases.
- User-visible frontend states.

Run focused tests during development, followed by applicable repository-wide checks:

- `pnpm format:check`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`

Never weaken or remove tests merely to obtain a passing result.

## 6. Review the final changes

Inspect the complete diff and Git status.

Check for:

- Unrelated modifications.
- Accidental secrets, environment files, or generated output.
- Personal planning documents or local-only files.
- Missing tests or documentation.
- Security and tenant-isolation regressions.
- Unnecessary dependencies or abstractions.
- Incomplete loading, error, empty, or success states.

Report the changed files, verification results, and remaining risks.

## 7. Human approval and Git workflow

- Work on a focused branch, never directly on `main`.
- Do not stage or commit before the required checks and review are complete.
- Do not push, open a pull request, merge, or deploy without explicit human authorization.
- Never force-push or discard user changes without approval.
- Stop at the appropriate approval boundary and explain the next action.

The AI agent assists with implementation and verification. The project owner retains control of Git operations, reviews, merges, and deployments.
