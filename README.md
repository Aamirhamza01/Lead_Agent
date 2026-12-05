# Scout — AI Lead Generator Agent

Next.js 16 · Drizzle + Postgres · Kimi K3.1 Pro.

## Setup

> First time here? Follow **[SETUP.md](SETUP.md)** for step-by-step instructions on getting every API key.

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL, AUTH_*, KIMI_*
npm run db:migrate           # applies migrations, including the lead-run ownership backfill
npm run dev
```

## Lead generation

After a business is added, **Generate leads** on the dashboard starts a background agent that:

1. plans 8–12 buyer-style queries with Kimi,
2. searches free public sources: Reddit, Hacker News (Algolia), Bluesky, GitHub issues and the web
   (Tavily if `TAVILY_API_KEY` is set, otherwise DuckDuckGo HTML, then SearXNG if `SEARXNG_URL` is set),
3. has Kimi qualify posts (intent + fit score) and saves leads within your plan limit,
4. looks for a **public** email (post/bio → company /contact, /about, /team → Hunter.io if configured; never guessed),
5. drafts a reply comment, a DM and (only when an email exists) a cold email.

Public data only: no social logins and no auto-posting. You copy a draft and post it yourself.
Progress shows in a floating card (bottom-right) that survives navigation.

### Background runner

**Local dev runs the agent in-process; production uses CloudHike Jobs.**

- **Local** (default): `POST /api/leads/generate` creates the run and executes it with Next's
  `after()`, so the request returns immediately and the agent keeps running in the server process.
  No tunnel needed.
- **Production**: when `NODE_ENV=production` and `JOBS_API_URL`, `JOBS_API_KEY` and a public
  `APP_URL` are set, the run is handed to [CloudHike Jobs](https://cloudhike.dev/docs/md/jobs), which calls
  `POST /api/jobs/lead-agent` (signed with `x-cloudhike-signature`, 300s timeout, no retries) and
  reports the outcome to `POST /api/jobs/webhook`. If CloudHike can't be reached, the app falls back
  to the local runner.

Runs that are still `queued`/`running` 7 minutes after they started (e.g. the server restarted)
are marked failed when usage or run status is next checked, so you can retry.

## Plans & scheduling

New accounts start on Free. Free includes two searches per day and up to five leads per search.
Pro includes ten searches per day, unlimited leads per search, and up to five enabled schedules.
`PRO_MAX_LEADS_PER_RUN` sets the technical ceiling for Pro searches and defaults to 100.
Quick and deep searches are available on both plans and share one per-search lead cap across
the web and cloud-computer phases.

Daily usage resets at midnight UTC and combines manual and scheduled searches across all of your
businesses. Queued, running, and successful searches use quota. A failed search releases its slot.
The sidebar shows remaining searches and the reset countdown.

In **Plans**, switch between Free and Pro when running in development. For a test deployment,
`ALLOW_PLAN_TOGGLE=true` enables the same controls. Leave this unset on public production
deployments. Payments are not integrated.

Pro users can choose daily, weekdays, or weekly searches in **Schedules**. The editor defaults
to the browser's time zone. CloudHike runs each schedule in its IANA time zone, including daylight
saving changes. Scheduled deep searches use quick mode when no cloud computer with connected
socials is available. Downgrading to Free pauses all schedules. **Run now** lets Pro users trigger
a schedule directly and uses the same quota and ownership checks.

For automatic scheduling, configure `JOBS_API_URL`, `JOBS_API_KEY`, and a publicly reachable
`APP_URL`. CloudHike calls `POST /api/jobs/scheduled-run` with the Jobs signature. On localhost,
create schedules and test them with **Run now**. The UI shows the next scheduled time and the
last attempt, including attempts skipped because quota was exhausted or a search was in flight.
[CloudHike recurring schedules documentation](https://cloudhike.dev/docs/jobs#recurring-schedules)

## Deep search (cloud computer)

**Generate leads → Deep search** runs two phases in one run (shared counters, dedupe by post/profile URL,
5-minute budget):

1. **Public web** (~90 s): the agent above, unchanged.
2. **Cloud computer** (the remaining time, max 40 browser steps): a [CloudHike.dev Cloud Computer](https://cloudhike.dev/docs/md/computers)
   — a Linux desktop with Chrome — where the user is signed in to their own X / LinkedIn / Instagram / Reddit / Facebook.
   For each of 3–6 planned searches it:
   - opens the search URL and **scrolls the results** (3×), reading the page text and every post/profile link;
   - **opens each promising post** (up to 5 per search) — by its link, or by clicking it on the results page and going
     Back afterwards — reads it in full, **clicks "Show more replies" / "Load more comments"** and scrolls through all
     comments; the author *and* commenters with buying intent become leads;
   - **opens each lead's profile** (plus LinkedIn "Contact info") for name, role, company, website, location and a
     publicly shown email, then runs the email finder (company /contact, /about, /team → Hunter);
   - drafts a reply, a DM and (with an email) a cold email.

   Kimi reads each page (text + links; a screenshot only as fallback) while the browser already moves to the next one.
   Each lead is saved **the moment it's found** (`source = "computer"`) and updated as its profile/email come in, so it
   shows up live on the dashboard. URLs are only accepted if they're actually on the page (no invented links).

Setup: deploy the **Cloud Computer** service on CloudHike, put `COMPUTERS_API_URL` and `COMPUTERS_API_KEY` in
`.env.local` (server only), then sign in on **Connect socials**. Each user gets exactly one computer
(`userId` = our user id), so sign-ins persist in its Chrome profile. Our DB only stores the connection status.

- **Read-only by design**: the browser opens URLs, scrolls, goes Back, and clicks **only** "show more"-type controls
  ("Show more replies", "Show probable spam", "Load more comments", "…see more") and post text (to open a post that has
  no link). The click target is found and checked inside Chrome against an allowlist; Follow, Like, Reply, Repost,
  Connect, Message, Share, sign-in and anything in sidebars, navigation or reply boxes is never clicked. It never types,
  submits or solves CAPTCHAs, and never opens messaging, settings or login URLs.
- **Human in the loop**: on a login wall, CAPTCHA or 2FA the run turns amber ("Your agent needs you") and pauses for up
  to 2 minutes. Open the computer, handle it, click **Done, continue**. If nobody responds, that site is skipped
  (and a login wall marks that connection as *expired*).
- If no account is connected or the computer can't start (out of credits, plan limit), the run finishes with the web
  results and shows a hint.
- When the run ends the computer is stopped to save credits — unless you're on the Connect socials page.

### CloudHike Free plan limits (Cloud Computer)

- **Idle auto-stop after 3 minutes** without mouse, keyboard or API activity (configurable 1–10 min under
  Cloud Computer → Settings). Stopped computers keep their files and sign-ins at no charge; after a day they are
  archived and the next start takes a little longer.
- **$1.00 a month** spent on computers per account (Basic = $0.10/hour, billed per second while running). Past that,
  starting returns 402 and the app shows "out of credits / allowance".
- **3 computers running at once** per account, 10 computers per project (403 when exceeded), 30 minutes max per run.

Pro/Scale raise these limits — see [Plans, limits and billing](https://cloudhike.dev/docs/md/plans-and-billing).
