# Setup guide (Phase 0)

Follow these steps in order. Each one ends with a way to check it worked.

## 1. Install the tools

You need Git, Node 22 and pnpm 10.

```bash
node -v            # should print v22.x
corepack enable    # makes the pnpm version in package.json available
pnpm -v            # should print 10.x
```

## 2. Prepare the project locally

From the project folder:

```bash
pnpm install       # creates pnpm-lock.yaml. This file MUST be committed.
pnpm format        # tidies formatting once, so CI's format check passes
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Open `LICENSE` and replace `YOUR NAME` with your name.

Check: all five commands finish without errors. If one fails, fix it before going on.

Then run it:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

Check: http://localhost:3000 shows the status "ok", and http://localhost:4000/health returns JSON.

## 3. Create the GitHub repository

Create a new empty public repository named `clivora` on GitHub (no README, no license, because
the project already has them). Then:

```bash
git init -b main
git add .
git commit -m "chore: initial project scaffold"
git remote add origin https://github.com/<your-username>/clivora.git
git push -u origin main
```

Check: the repository page shows your files, and the Actions tab shows a CI run that turns green.

## 4. Protect the main branch

On GitHub: Settings, then Rules, then Rulesets, then New branch ruleset.

- Target the default branch.
- Turn on "Require a pull request before merging".
- Turn on "Require status checks to pass" and add the check named `check`.
- Turn on "Block force pushes".

Run CI at least once first, otherwise the `check` name is not offered in the list.

From now on, work on a branch and merge by pull request:

```bash
git switch -c feat/my-change
# ...edit, commit...
git push -u origin feat/my-change
```

## 5. Deploy the API on Render

1. Create a free Render account and connect your GitHub account.
2. New, then Blueprint, then pick the `clivora` repository. Render reads `render.yaml`.
3. When asked for `WEB_ORIGIN`, enter a temporary value such as `http://localhost:3000`. You
   change it in step 6.
4. Wait for the first deploy to finish.

Check: `https://<your-service>.onrender.com/health` returns JSON with `"status":"ok"`.

If the build fails with a lockfile error, you forgot to commit `pnpm-lock.yaml`.

## 6. Deploy the web app on Vercel

1. Create a free Vercel account and import the `clivora` repository.
2. Set "Root Directory" to `apps/web`.
3. Add the environment variable `NEXT_PUBLIC_API_URL` with your Render address (no trailing
   slash). Add it before the first build, because it is baked in at build time.
4. Deploy.
5. Go back to Render and set `WEB_ORIGIN` to your Vercel address, then let it redeploy.

Check: your Vercel address shows the API status "ok". The first load can take up to a minute while
the free API wakes up.

Vercel's free plan is meant for non-commercial projects, which fits a portfolio demo. If you ever
want to run this for a real clinic, move to Netlify or a paid plan. See `docs/LIMITS.md`.

If Vercel fails to install a workspace package, check that "Include source files outside of the
Root Directory" is on in the project settings (it is on by default).

## 7. Keep the API awake and watch it

Render's free service sleeps when idle, so the first request after a pause is slow.

1. Create a free UptimeRobot account.
2. Add an HTTP(s) monitor for `https://<your-service>.onrender.com/health`, every 5 minutes.

Check: the monitor shows "Up".

Optionally create a free Sentry account now. We wire it into the code in a later phase.

## 8. Create the other accounts

Create these now so nothing blocks you later. Nothing needs configuring yet.

- Neon (Postgres), then in its SQL editor run `CREATE EXTENSION btree_gist;`
- Brevo (email) — Clivora uses Brevo's HTTPS transactional email API (`https://api.brevo.com/v3/smtp/email`) over port 443 because Render Free blocks outbound SMTP ports. Configure `BREVO_API_KEY` (a Brevo v3 API key, not an SMTP key) and `EMAIL_FROM` (a verified sender address in Brevo) in `apps/api/.env` and Render.
- Razorpay (test mode) — configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` together (live keys are rejected).
- Agora (video) — configure `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` together (see section 10 below). If neither is set, the API still starts and video endpoints return `503 video_unavailable`.

Then fill in `docs/LIMITS.md` with the real limits you see on each pricing page.

## 9. Production environment and maintenance cleanup

In production (`NODE_ENV=production`), the API also requires:

- `WEB_ORIGIN`: explicit HTTPS frontend origin (no localhost HTTP fallback).
- `JWT_SECRET` and `JWT_REFRESH_SECRET`: distinct secrets, each at least 32 non-whitespace characters.
- `OTP_SECRET`: at least 32 non-whitespace characters.
- `BREVO_API_KEY` (v3 API key, not `xsmtpsib-` SMTP key) and verified `EMAIL_FROM`.

### External maintenance cleanup endpoint

Because Render Free can sleep, Clivora does not use an in-process cron job. Instead, an external scheduler (such as a GitHub Actions scheduled workflow) should call:

- **Endpoint:** `POST /internal/maintenance/cleanup`
- **Authorization:** `Authorization: Bearer <MAINTENANCE_TOKEN>` (optional env var; at least 32 non-whitespace characters)
- **Responses:**
  - `200 { "ok": true }` on success (no row counts or internal details are returned)
  - `401 { "error": "unauthorized" }` when the bearer token is missing or invalid
  - `503 { "error": "maintenance_unavailable" }` when `MAINTENANCE_TOKEN` is not configured
- **Behavior:** Runs one idempotent, bounded batch (up to 200 rows per table) expiring stale `held` appointments, ending stale `scheduled`/`live` video consultations past their join window (`endsAt + 30 min`), and pruning expired OTPs/reset tokens/unaccepted invites older than 24 hours, plus `payment_webhook_events` older than 30 days. Active holds, confirmed appointments, accepted invites, and recent webhook deduplication records are preserved.

No external scheduler is activated by the repository automatically. Configure the schedule and `MAINTENANCE_TOKEN` secret manually when ready.

## 10. Video consultations (Agora RTC)

1. Create an Agora account and create a project in the Agora Console with **Secured mode: App ID + Token**.
2. Copy the **App ID** and **Primary Certificate** into `apps/api/.env` (and Render environment variables in production) as a paired set:
   - `AGORA_APP_ID=<your-agora-app-id>`
   - `AGORA_APP_CERTIFICATE=<your-agora-app-certificate>`
     Never put `AGORA_APP_CERTIFICATE` in `apps/web` or any `NEXT_PUBLIC_*` variable.
3. Apply the additive Prisma migration (`20261230153000_phase5_video_consultations`) to the appropriate database:
   - **Neon test branch:** Already applied.
   - **Production database:** Not applied. Production migration is manual, requires explicit approval, and must be applied before deploying code that depends on the new schema (`video_consultations` and `EmailOtpPurpose.video_recovery`).
4. **HTTPS and browser permissions:** Camera and microphone access (`getUserMedia`) requires a secure context (`https://` in production or `http://localhost` locally). Routes `/consult/[clinicSlug]` and `/doctor/appointments/[id]/video` send `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`, and Agora `connect-src` CSP headers.
5. **Unconfigured behavior:** Leaving both `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` unset is valid; setting only one fails API config validation on startup. Video join and recovery-verify endpoints fail closed with `503 { "error": "video_unavailable" }`.
6. **Manual 2-browser test procedure (after migrating and configuring Agora):**
   - Book a `virtual` appointment within the join window (`[startsAt - 15m, endsAt + 30m]`).
   - Copy/open the private `/consult/<clinicSlug>#token=<manageToken>` link from the confirmation screen in an incognito browser or second device. Confirm the `#token=...` fragment disappears immediately from the address bar.
   - Sign in as the assigned doctor in the primary browser, open the appointment, and click **Open video consultation** -> **Join consultation**.
   - Verify two-way audio/video, mic mute, camera toggle, duplicate-tab warning, doctor **End consultation** confirmation, and patient OTP recovery (booking reference + booking email).

## Phase 0 is done when

- [ ] A push to `main` runs CI and it passes.
- [ ] Render deploys the API and `/health` works.
- [ ] Vercel deploys the web app and shows the API status.
- [ ] `main` is protected, and you merge through pull requests.
- [ ] UptimeRobot watches `/health`.
- [ ] All accounts exist and `docs/LIMITS.md` is filled in.
- [ ] `btree_gist` works on Neon.
