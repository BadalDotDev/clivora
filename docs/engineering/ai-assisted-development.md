# AI-Assisted Development Workflow

## 1. Purpose

AI coding tools help accelerate implementation, exploration, testing, and code review.

They do not replace engineering judgment, security review, or human approval.

Clivora currently supports:

- OpenAI Codex
- Google Antigravity

Both tools must follow the repository instructions in `AGENTS.md` and the applicable skills in `.agents/skills/`.

## 2. Source of truth

When working on Clivora, follow this priority:

1. Product requirements and approved architectural decisions.
2. Repository-wide instructions in `AGENTS.md`.
3. Relevant skill instructions in `.agents/skills/`.
4. Existing implementation and established repository conventions.

If instructions conflict or requirements are unclear, stop and ask rather than inventing a decision.

## 3. Recommended workflow

For a feature or meaningful code change:

1. Understand the requirement and inspect the existing implementation.
2. Identify affected files, dependencies, risks, and tests.
3. Assess documentation impact using the ownership rules in `AGENTS.md`.
4. Present a concise implementation plan, including documentation changes.
5. Wait for approval when the scope or architectural decisions need confirmation.
6. Implement incrementally.
7. Update affected documentation to reflect implemented behavior.
8. Run relevant tests and repository checks.
9. Review the complete diff for correctness, security, documentation accuracy, and unintended changes.
10. Report changed files, test results, documentation decisions, and remaining risks.

Use the `implement-feature` skill for this workflow.

If no documentation update is necessary, explain why in the pull request description.

Never document planned behavior as if it were already implemented.

## 4. Tool responsibilities

Antigravity and Codex may both be used for:

- Understanding unfamiliar code.
- Planning implementation.
- Writing and modifying code.
- Adding and updating tests.
- Investigating errors.
- Reviewing diffs.
- Improving documentation.

Avoid having multiple agents independently modify the same files at the same time.

When one tool implements a change, the other may review it without making overlapping modifications.

## 5. Human approval boundaries

AI tools must not independently:

- Commit changes.
- Push branches.
- Open pull requests.
- Merge pull requests.
- Deploy applications.
- Modify production environment variables.
- Apply production database migrations.
- Delete or overwrite user work.

These actions require explicit human authorization.

## 6. Security requirements

- Never expose secrets or environment variable values in prompts, reports, or generated documentation.
- Never use real patient information.
- Never weaken authentication, authorization, or tenant isolation to make tests pass.
- Do not trust frontend authorization as an API security control.
- Preserve database integrity constraints.
- Report security-sensitive changes and risks explicitly.

## 7. Dependency and architecture decisions

AI tools must not add dependencies or introduce architectural abstractions without a concrete reason.

Before proposing a new dependency or significant architectural change:

1. Explain the problem it solves.
2. Explain why existing functionality is insufficient.
3. Describe the maintenance and security trade-offs.
4. Prefer the smallest maintainable solution.

## 8. Completion report

After completing a task, report:

- Summary of implementation.
- Files created, modified, or deleted.
- Tests and checks executed.
- Results of those checks.
- Security considerations.
- Known limitations and follow-up work.

Never claim a check passed unless it was actually executed and its result was observed.
