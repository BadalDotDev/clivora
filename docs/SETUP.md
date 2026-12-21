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
- Razorpay (test mode)
- Agora (video)

Then fill in `docs/LIMITS.md` with the real limits you see on each pricing page.

## Phase 0 is done when

- [ ] A push to `main` runs CI and it passes.
- [ ] Render deploys the API and `/health` works.
- [ ] Vercel deploys the web app and shows the API status.
- [ ] `main` is protected, and you merge through pull requests.
- [ ] UptimeRobot watches `/health`.
- [ ] All accounts exist and `docs/LIMITS.md` is filled in.
- [ ] `btree_gist` works on Neon.
