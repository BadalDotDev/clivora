# Clivora: Project Plan

Dec 6, 2026 · @Badal

## Goals and constraints

We are building an appointment-booking and video-consultation platform for many independent clinics. Patients book as guests without an account. Doctors, clinic admins and a platform admin (you) use role-based portals. One developer builds it, and it runs at zero cost.

- Our own Postgres database is the source of truth for clinics, doctors, availability and appointments. No external EHR sits underneath.
- Stack: Next.js (TypeScript) frontend, Node/Express (TypeScript) API, shared Zod schemas in one monorepo.
- Zero spend: every service runs on a free tier. Anything with no reliable free option is deferred or replaced, not paid for.
- Out of scope for v1: medical records, prescriptions, real-money payments, insurance.
- Patient data is sensitive from day one. Use fake data until a privacy review is done (India's DPDP Act 2023 applies if we serve Indian patients).

## Features by role

MVP is the smallest set that lets a patient book and attend a consultation end to end. Everything marked v2 waits until the MVP works. The decision tables further down go into more detail (closures, booking on behalf of a patient, prices, seeding and demo mode); where they differ from this table, they win.

| Role | Feature | Phase |
| --- | --- | --- |
| Platform admin | Onboard clinics and create each clinic's first admin account | MVP |
| Platform admin | Suspend or remove a clinic | v2 |
| All staff | Email + password login, JWT with role claims (platform\_admin, clinic\_admin, doctor) | MVP |
| All staff | Password reset by email | MVP |
| All | English-only UI | MVP |
| Clinic admin | Create and edit branches and services | MVP |
| Clinic admin | Invite doctors by email link; assign them to branches and services | MVP |
| Clinic admin | Choose payment mode: pay online (test mode) or pay at clinic | MVP |
| Clinic admin | View all appointments, filter by branch, doctor, date, status | MVP |
| Clinic admin | Cancel or reschedule any appointment | MVP |
| Clinic admin | Reports: bookings per doctor, no-show rate | v2 |
| Clinic admin | Staff accounts with limited permissions | v2 |
| Doctor | Accept invite and set a password | MVP |
| Doctor | Set weekly working hours and slot length per branch | MVP |
| Doctor | Block out leave and holidays | MVP |
| Doctor | See upcoming appointments and patient details | MVP |
| Doctor | Mark appointment completed or no-show | MVP |
| Doctor | Join video call from the appointment | MVP |
| Doctor | Private visit notes | v2 |
| Patient (guest) | Choose a clinic, then browse its branches, services and doctors | MVP |
| Patient (guest) | See real open slots, book in-clinic or virtual | MVP |
| Patient (guest) | Email OTP to verify the email address before booking | MVP |
| Patient (guest) | Pay online in test mode (fake money), or choose pay at clinic, depending on the clinic's setting | MVP |
| Patient (guest) | Confirmation email with calendar file (.ics) and a private manage link | MVP |
| Patient (guest) | Manage the appointment through the private link: view, cancel, reschedule | MVP |
| Patient (guest) | Join video call from the emailed link | MVP |
| Patient (guest) | Reminder emails 24 hours and 1 hour before | v2 |
| Patient (guest) | SMS OTP and SMS reminders | v2 |
| Patient (guest) | Ratings and reviews | v2 |
| System | Real-money payments (needs gateway verification and fees) | v2 |
| System | Double-booking prevented by a database constraint | MVP |
| System | Audit log of who changed which appointment | MVP |

## Zero-cost stack

Every row has a free option today. Limits below are approximate and come from memory, so verifying them is the first task in Phase 0.

| Need | Choice | Watch out for |
| --- | --- | --- |
| Code and CI | GitHub (public repo) + GitHub Actions | Actions minutes are free for public repos |
| Frontend hosting | Vercel Hobby (Netlify as the fallback) | Hobby is for non-commercial use only: fine for a portfolio demo, but move to Netlify or a paid plan for a real clinic |
| API hosting | Render free web service | Sleeps after idle time, so the first request is slow (cold start); a free uptime pinger keeps it warm |
| Database | Neon free Postgres | Small storage cap; scales to zero, so the first query after idle is slower |
| Auth | Own JWT + bcrypt in the API | We own security: short token life, refresh tokens, rate limiting |
| Video | Agora free tier (about 10,000 minutes a month) | Needs token generation on the API; fall back to Jitsi if the cap is hit |
| Email | Brevo free tier | Sends from one verified sender address, so no domain is needed; there is a daily send cap |
| SMS | None free and reliable | Use email OTP in MVP; add SMS in v2 only if budget appears |
| Errors and uptime | Sentry free + UptimeRobot free | Free-tier event limits |
| Domain | Free platform subdomains | A custom domain costs money, so defer it |

Code choices: pnpm workspaces monorepo (`apps/web`, `apps/api`, `packages/shared`), Zod for validation, Prisma for Postgres, Vitest for tests, `ics` package for calendar files.

## GitHub setup

One public monorepo, trunk-based flow with short-lived branches, and CI that blocks broken code from `main`.

1. Create a public repo (for example `clivora`) with a README, `.gitignore` for Node, and the MIT license.
2. Commit the monorepo skeleton: `apps/web`, `apps/api`, `packages/shared`, `docs/`, `pnpm-workspace.yaml`.
3. Branches: `main` is always deployable. Work happens on `feat/<name>` or `fix/<name>` branches and merges by pull request, even though you are solo, so CI runs and history stays readable.
4. Protect `main`: require the CI check to pass before merge, and block force pushes.
5. Commit style: Conventional Commits (`feat:`, `fix:`, `chore:`).
6. Secrets (`JWT_SECRET`, `DATABASE_URL`, Agora keys) live only in GitHub Actions secrets and each host's environment settings. Commit a `.env.example` with empty values, never a real `.env`.
7. GitHub Actions on every pull request: install, lint, type-check, test, build. A second workflow deploys `main` to the hosts.
8. Track work in GitHub Issues and a free GitHub Project board (columns: Backlog, In progress, Review, Done), one issue per feature row above.

## Development process

Work in six phases, backend first within each phase. A phase is finished only when its exit check passes; then merge, deploy to the free hosts, and move on.

| Phase | Scope | Done when |
| --- | --- | --- |
| 0. Foundations | Repo, monorepo skeleton, CI, hosting accounts, verify free-tier limits, `.env.example` | A hello-world API and web app deploy from `main` automatically |
| 1. Data and auth | Database schema, migrations, seed data, staff login, doctor invites, password reset, role middleware for 3 staff roles | Each role can log in and is blocked from the other roles' endpoints |
| 2. Clinic admin portal | Platform admin onboards clinics; CRUD for branches and services; doctor invites; payment-mode setting; appointments overview | Admin can set up a full clinic with doctors through the UI |
| 3. Availability and slots | Doctor weekly hours, leave, slot generation, double-booking constraint | Two simultaneous bookings for one slot: exactly one succeeds (test proves it) |
| 4. Patient booking | Clinic, service, doctor and slot pickers; guest details with email OTP; test-mode payment or pay at clinic; confirmation; manage link; `.ics` email | A guest books, pays with a test card, receives the email, and cancels through the link, with no manual help |
| 5. Video and polish | Agora token endpoint, call page, completed/no-show flow, demo seed data and nightly reset, errors, accessibility, mobile pass | Patient and doctor complete a real video call from two devices |

Per-feature routine:

1. Write the Zod schema in `packages/shared` first.
2. Build the API endpoint with a test.
3. Build the screen against that endpoint.
4. Open a pull request, let CI pass, merge, and confirm the deploy.

A feature is done when it has a passing test, handles the empty and error states, and works on a phone-sized screen.

## Decisions

These shape the schema, so they are fixed before Phase 1.

| Topic | Decision |
| --- | --- |
| Languages | English only. No i18n library in the MVP. |
| Purpose | Portfolio and demo product. Fake data only, seeded demo clinics, demo logins shown on the login page. |
| Tenancy | Many independent clinics. Every clinic-owned table carries a `clinic_id` and the API checks it on every query. A fourth role, `platform_admin`, is you: you onboard each clinic. |
| Time zone | Store all times in UTC. Each clinic stores its own time zone name (for example `Asia/Kolkata`), and the UI shows times in the clinic's zone. No global choice needed. |
| Appointment length | Set per doctor (minutes per slot). |
| Multiple branches | A doctor belongs to one clinic and can work at several of its branches. Availability is set per doctor per branch, and a doctor cannot be booked in two places at the same time. |
| Cancellation | Patients can cancel or reschedule up to 24 hours before the start. Clinic admins can override at any time. The window is a per-clinic setting with 24 hours as the default. |
| ORM | Prisma. It suits a first ORM: the schema file reads like documentation, it generates TypeScript types, and migrations are one command. Employers recognise it. |
| Repository | Public GitHub repo with the MIT license, so it can go on job profiles. The project is called Clivora. No client name, no client code. |

Still open:

- [ ] Repo name (decided: `clivora`)
- [ ] Clinics are onboarded by you; self-signup is v2 (decided)

### Booking flow decisions

| Topic | Decision |
| --- | --- |
| Order of steps | Clinic, branch, service, doctor and visit type, date and time, details with email OTP, payment, confirmation. The branch step is skipped when a clinic has one branch. |
| Finding a clinic | A clinic list with search and a city filter, plus a direct booking link per clinic (for example `/c/<clinic-slug>`) that skips the list. |
| Clinic page shows | Name, logo, short description, city, branches with address and phone, opening hours. |
| Services | One flat list per clinic, with an optional category label used only for grouping. |
| Price | Set per doctor. A doctor can have a different price for each service they offer. |
| Visit types | Each service lists the visit types it allows (in-clinic, virtual). Each doctor chooses which of those they offer. Patients only see combinations that are possible. |
| Doctor card | Photo, name, specialty, years of experience, languages spoken, price for the chosen service, visit types offered. |
| Next available slot | Each doctor card shows the doctor's next open slot, for example "Next available: tomorrow 10:30". |
| Any available doctor | Letting patients skip the doctor choice and take the earliest slot is v2. |
| Booking window | Patients can book up to 30 days ahead. The calendar shows only days that have open slots. |
| Minimum notice | Slots starting within 2 hours are not offered. Each clinic can change this. |
| Slot hold | A chosen slot is held for 10 minutes while the patient enters details, verifies the OTP and pays. It is released if they abandon the booking. |
| Patient details | Full name, email, phone number and an optional reason for the visit. The phone number is stored for the clinic but not verified. |
| Email OTP | A 6-digit code emailed to the patient, valid for 10 minutes, with 5 wrong attempts allowed before a new code is needed. Required on every booking. |
| Booking for someone else | Letting a parent book for a child under their own email is v2. |
| Payment gateway | Razorpay in test mode (fake cards, no real money), prices in INR. |
| Refunds | Full refund if the patient cancels more than 24 hours before the visit, none inside 24 hours. A clinic admin can still refund manually. Refunds are simulated in test mode. |
| Pay at clinic | The booking is confirmed right after the OTP and payment shows as due at clinic. The clinic admin or doctor can mark it paid after the visit. |
| Rescheduling | Through the private link, to a new slot with the same doctor and service, so the price is unchanged. Follows the same 24-hour rule as cancelling. A different doctor means cancelling and booking again. |
| Emails | The patient gets a confirmation with a calendar file and the manage link. The doctor is emailed when a booking is made or cancelled. |
| Video call window | The join button opens 10 minutes before the start and stays open until 15 minutes after the slot ends. Patient joins from the emailed link, doctor from the portal, and the doctor marks the visit completed afterwards. |

### Doctor portal decisions

| Topic | Decision |
| --- | --- |
| Weekly hours | Set per branch and weekday, with more than one block in a day (for example 9:00 to 13:00 and 15:00 to 18:00). A weekday with no hours is a regular day off. |
| Buffer | An optional buffer between appointments, with a default of 0 minutes. |
| Leave and holidays | One-off days off are saved as date ranges. |
| Leave on a booked day | The system lists the affected appointments, and the doctor must cancel them first. Each cancellation gives the patient a full refund and an email. Only then is the leave saved. |
| Appointment view | A day and week calendar plus an upcoming list. Each appointment shows the patient's name, phone, email, reason for the visit, visit type and payment status. |

### Clinic admin portal decisions

| Topic | Decision |
| --- | --- |
| Doctor's own leave | Doctors set their own planned leave, since they know their plans. It takes effect immediately, under the cancel-first rule. A clinic admin can also add or remove leave for any doctor. An approval step is v2. |
| Clinic-wide closures | The clinic admin can close the whole clinic or a single branch on chosen dates. All slots on those dates disappear, and the cancel-first rule applies if bookings exist. |
| Booking on behalf of a patient | The clinic admin can create an appointment for walk-in and phone patients, using the same slot rules. It is marked pay at clinic. |
| Prices | Only the clinic admin sets each doctor's price per service. Doctors control their own hours and leave. |

### Platform admin and demo decisions

| Topic | Decision |
| --- | --- |
| Onboarding a clinic | The platform admin enters the clinic name, URL slug, time zone and the first admin's email. The system emails that admin an invite to set a password. |
| Seed data | Three fake clinics with branches, services and doctors, plus demo logins for each role on the login page. Demo data resets nightly. |
| Seeding from the UI | Only the platform admin can do it: an "include sample data" option when creating a clinic, and a "reset demo data" button. |
| Demo OTP | In demo mode the guest-booking OTP shows on screen instead of being emailed. The switch is a server setting, off by default, and never controlled by the browser. It applies only to guest booking, never to staff logins, and a visible banner says demo mode is on. |

## Data model

Fifteen tables. Every clinic-owned table has a `clinic_id`. Money is stored as whole paise (integers), never decimals. Every timestamp is stored in UTC.

| Table | Purpose | Key columns |
| --- | --- | --- |
| `clinics` | One row per clinic | `id`, `name`, `slug` (unique), `timezone`, `cancellation_hours`, `min_notice_hours`, `payment_mode`, `is_demo` |
| `branches` | Clinic locations | `id`, `clinic_id`, `name`, `address`, `city`, `phone` |
| `users` | Staff logins only | `id`, `clinic_id` (empty for platform admin), `role`, `email` (unique), `password_hash`, `is_active` |
| `invites` | Pending staff invites | `id`, `email`, `role`, `clinic_id`, `token_hash`, `expires_at`, `accepted_at` |
| `doctors` | Doctor profile, one per doctor user | `id`, `user_id`, `clinic_id`, `specialty`, `bio`, `photo_url`, `years_experience`, `languages`, `slot_minutes`, `buffer_minutes`, `is_active` |
| `services` | What a clinic offers | `id`, `clinic_id`, `name`, `category`, `allowed_visit_types`, `is_active` |
| `doctor_services` | What each doctor offers, and the price | `doctor_id`, `service_id`, `price_paise`, `visit_types` |
| `doctor_branches` | Which branches a doctor works at | `doctor_id`, `branch_id` |
| `availability_rules` | Weekly working hours | `id`, `doctor_id`, `branch_id`, `weekday` (0 to 6), `start_time`, `end_time` |
| `time_off` | Leave and closures | `id`, `clinic_id`, `doctor_id` (empty means whole clinic), `branch_id` (empty means all branches), `starts_on`, `ends_on`, `reason` |
| `patients` | Guest contact details, per clinic | `id`, `clinic_id`, `name`, `email`, `phone`; unique on `clinic_id` + `email` |
| `appointments` | Bookings and slot holds | `id`, `clinic_id`, `branch_id`, `doctor_id`, `service_id`, `patient_id`, `starts_at`, `ends_at`, `visit_type`, `status`, `price_paise`, `payment_mode`, `payment_status`, `hold_expires_at`, `manage_token_hash`, `reason`, `created_by` |
| `payments` | Payment attempts and refunds | `id`, `appointment_id`, `provider`, `provider_order_id`, `provider_payment_id`, `amount_paise`, `status`, `refunded_paise` |
| `email_otps` | Guest email verification | `id`, `email`, `code_hash`, `expires_at`, `attempts`, `used_at` |
| `audit_log` | Who changed what | `id`, `clinic_id`, `actor_user_id`, `action`, `entity`, `entity_id`, `created_at`, `details` |

Status values:

- Appointment `status`: `held`, `confirmed`, `cancelled`, `completed`, `no_show`, `expired`.
- Appointment `payment_status`: `pending`, `due_at_clinic`, `paid`, `refunded`, `failed`.

Rules the database and API must enforce:

1. **No double booking.** A Postgres exclusion constraint on `appointments` stops two rows for the same doctor with overlapping time ranges while `status` is `held` or `confirmed`. It needs the `btree_gist` extension. Prisma cannot declare this, so it goes in one hand-written SQL migration.
2. **Expired holds free their slot.** Before inserting a new hold, the same transaction marks old expired holds as `expired`. A scheduled sweep does the same every few minutes.
3. **Tenant safety.** For staff, `clinic_id` always comes from the login token, never from the request body. Public routes get it from the clinic slug. Every query filters by it, and there is a test that proves clinic A cannot read clinic B.
4. **Deactivate, never delete** doctors, services and branches, so past appointments keep their history.
5. **Prices are copied** onto the appointment when it is booked, so a later price change never alters an old booking.
6. **Times of day** in `availability_rules` are clinic-local. The slot engine converts them to UTC using the clinic's time zone.

## Detailed build plan

How to use this plan: work through the phases in order. Make each checkbox one GitHub issue, one branch and one pull request. Do not start the next phase until the exit check of the current one passes. Sizes are rough: S is a day or two, M is a week, L is two weeks, at about 10 hours of work a week. At that pace the whole build is roughly 12 to 16 weeks; treat that as a guess and adjust after Phase 1.

Folder layout to aim for:

- `apps/api/src/routes` (one file per area), `services` (business logic), `middleware`, `jobs`, `lib` (email, payments, video)
- `apps/api/prisma` (schema, migrations, seed)
- `apps/web/app` with route groups for public booking, `platform`, `admin`, `doctor`
- `packages/shared` (Zod schemas, types, the slot engine)

### Phase 0: Foundations (size S)

- [ ] Create the public GitHub repo `clivora` with the MIT license and a Node `.gitignore`.
- [ ] Set up the pnpm workspace with `apps/web` (Next.js, TypeScript, Tailwind), `apps/api` (Express, TypeScript) and `packages/shared`.
- [ ] Add TypeScript strict mode, ESLint, Prettier and Vitest, with root scripts `dev`, `build`, `lint`, `test`.
- [ ] Create free accounts: Neon, Render, Cloudflare Pages or Netlify, Brevo, Razorpay (test mode), Agora, Sentry, UptimeRobot.
- [ ] Write the real free-tier limits of each into `docs/LIMITS.md`, and check them against the stack table in this doc.
- [ ] On a throwaway Neon database, run `CREATE EXTENSION btree_gist;` to confirm the double-booking constraint will work.
- [ ] Add `.env.example` files for api and web. Put real secrets only in host settings and GitHub Actions secrets.
- [ ] GitHub Actions: on every pull request run install, lint, type-check, test, build. Protect `main` so CI must pass.
- [ ] Deploy a hello world: `GET /health` on Render, and a web page that calls it. Add a deploy workflow for `main`.
- [ ] Point UptimeRobot at `/health` every 5 minutes.

* Exit check: a push to `main` deploys both apps, and the web page shows the API's health response.

### Phase 1: Data and auth (size M)

- [ ] Install Prisma and write `schema.prisma` for every table above. Run the first migration.
- [ ] Add the hand-written SQL migration for `btree_gist` and the no-overlap constraint on `appointments`.
- [ ] Write a seed script that creates the platform admin user (email and password from env vars).
- [ ] Write the Zod schemas for auth requests in `packages/shared`.
- [ ] Build the auth routes: `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, plus `GET /invites/:token` and `POST /invites/:token/accept`.
- [ ] Hash passwords with argon2 or bcrypt. Use a 15-minute access token and a 7-day refresh token in an httpOnly cookie. Revoking tokens is v2.
- [ ] Add middleware: `requireAuth`, `requireRole`, a tenant helper that reads `clinic_id` from the token, a Zod validation wrapper, one central error handler, `helmet`, CORS limited to the web origin, and rate limits on login and OTP routes.
- [ ] Build an email wrapper using Brevo over SMTP. In development it prints emails to the console instead.
- [ ] Web: login page, redirect by role, protected layouts for `platform`, `admin` and `doctor`, and a small auth context.
- [ ] Tests: login works, a doctor is blocked from admin routes, an admin of clinic A is blocked from clinic B.

* Exit check: all three staff roles can log in, and the blocked cases above are covered by passing tests.

### Phase 2: Clinic setup (size L)

- [ ] Platform admin API and UI: create a clinic (name, slug, time zone, first admin email), list clinics, edit, and send the invite email.
- [ ] Clinic admin API and UI for branches: create, edit, deactivate.
- [ ] Clinic admin API and UI for services: name, category, allowed visit types.
- [ ] Doctor invites: admin enters name, email, specialty. The doctor receives a link, sets a password, then completes a profile (bio, years of experience, languages, photo URL).
- [ ] Assign each doctor to branches, and to services with a price and the visit types they offer.
- [ ] Clinic settings page: cancellation window, minimum notice, payment mode (online test mode or pay at clinic).
- [ ] Doctor photos: start with a photo URL field and initials as a fallback. Cloudinary's free tier is an option later.
- [ ] Placeholder appointments page for the admin, empty for now.

* Exit check: starting from an empty database, the platform admin creates a clinic and the clinic admin sets up branches, services and a doctor with a price, entirely through the UI.

### Phase 3: Availability and slots (size L, the riskiest phase)

- [ ] Doctor UI: weekly hours editor with several blocks per day per branch, plus slot length and buffer.
- [ ] Doctor UI: leave editor. Admin UI: clinic-wide and branch closures, and leave on behalf of a doctor.
- [ ] Write the slot engine as a pure function in `packages/shared`. Inputs: the doctor's rules, time off, existing appointments, the current time, the clinic's time zone, minimum notice, the 30-day window, slot length and buffer. Output: the list of open slot start times in UTC.
- [ ] Unit-test the engine heavily: multiple blocks in a day, buffers, a day off, a closure, minimum notice, the 30-day edge, and a time zone with daylight saving as well as `Asia/Kolkata`.
- [ ] Endpoints: `GET /public/clinics/:slug/doctors/:id/slots` and a next-available lookup used by the doctor cards.
- [ ] Hold endpoint `POST /public/holds`: one transaction that expires old holds, inserts a `held` appointment for 10 minutes, and returns `409` if the exclusion constraint fires.
- [ ] Concurrency test: two simultaneous holds on the same slot, where exactly one succeeds.
- [ ] Leave on a booked day: an endpoint that lists the affected appointments, and one that cancels them (full refund, email) and saves the leave in one step.

* Exit check: the concurrency test passes, and the slot engine's unit tests cover every case in the list above.

### Phase 4: Patient booking and daily operations (size L)

- [ ] Public read APIs: clinics (search and city filter), clinic by slug, its branches, services, and doctors filtered by branch and service, with price and next available slot.
- [ ] OTP: `POST /public/otp/request` and `/public/otp/verify`. Store only a hash, 10-minute expiry, 5 attempts, rate limited. In demo mode the code is returned in the response.
- [ ] Patient details endpoint that upserts the patient by clinic and email.
- [ ] Online payment: create a Razorpay order, open Razorpay Checkout on the web, and handle the webhook with signature verification to confirm the appointment. Handle a payment that arrives after the hold expired.
- [ ] Pay at clinic: confirm straight after OTP with `payment_status` set to `due_at_clinic`.
- [ ] Confirmation email with a calendar file (the `ics` package) and the private manage link. The link holds a random 32-byte token, and only its hash is stored.
- [ ] Manage page by token: view, cancel (refund rule from the clinic settings) and reschedule to a slot with the same doctor and service.
- [ ] Doctor email on new and cancelled bookings.
- [ ] Hold sweep: a protected `/jobs/sweep` endpoint called every few minutes by a scheduled GitHub Actions workflow. This also keeps the free API awake.
- [ ] Web booking wizard: clinic list or direct `/c/<slug>` link, branch, service, doctor, date and time, details, OTP, payment, confirmation. Add a hold countdown timer. Build it for phone screens first.
- [ ] Clinic admin pages: appointments table with filters, cancel, reschedule, book on behalf of a patient, mark paid, manual refund.
- [ ] Doctor pages: day and week calendar, upcoming list, mark completed or no-show.
- [ ] Write an `audit_log` row for every appointment change.

* Exit check: a guest books and pays with a test card, receives the email, and cancels through the link, with no manual help. Pay at clinic works too.

### Phase 5: Video, demo and polish (size M)

- [ ] Agora token endpoint: the patient authenticates with the manage token, the doctor with their login. Allow joining from 10 minutes before the start until 15 minutes after the end.
- [ ] Call page with the Agora Web SDK: permission prompts, mute, leave, and a clear message if the connection drops.
- [ ] Demo seed script: three clinics with branches, services, doctors, availability and some past and future appointments.
- [ ] `POST /platform/demo/reset` for the platform admin, plus a nightly scheduled workflow that calls it.
- [ ] Demo mode flag on the server, the visible banner, and demo logins on the login page.
- [ ] Polish: loading, empty and error states, keyboard and screen reader pass, contrast check, and a test at 375 pixels wide.
- [ ] Security checklist: rate limits on, CORS locked, `helmet` on, no secrets in git history, every route validated, tenant tests passing.
- [ ] README for the job-profile audience: what it is, a short screen recording, the architecture and data model diagrams, setup steps, the live demo link, demo logins, and what you would build next.

* Exit check: a patient and a doctor complete a real video call from two devices, and the demo resets cleanly.
