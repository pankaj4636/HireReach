# HireReach

AI-powered recruiter discovery and cold-email automation for students and job seekers.

Upload a resume → pick a target role → discover companies and recruiters (with sources) → let AI research each company and write an honest, personalised email → review and approve → send from your own Gmail → replies are detected and classified, follow-ups stop automatically.

## Stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js 15 (App Router) + TypeScript | One codebase for UI and API routes; deploys anywhere |
| Database | PostgreSQL + Prisma | Relational CRM data, migrations, type-safe queries |
| Auth | Email/password (bcrypt) + Google sign-in, DB-backed sessions (httpOnly cookie) | Simple, auditable, no third-party auth lock-in |
| Email | Gmail API via Google OAuth (send, compose, readonly scopes) | Mail leaves from the user's own account; replies can be tracked |
| AI | Claude (`claude-opus-5-5`) via `@anthropic-ai/sdk` | Structured outputs for resume parsing and emails; server-side web search for company research |
| Contact data | Hunter.io API + the company's own public website (robots.txt-aware) | Licensed, sourced business emails. Nothing is guessed |
| Jobs | DB-backed scheduler (`npm run worker` or `/api/cron/tick`) | No Redis needed; single-flight lease prevents double sends |
| UI | Tailwind CSS v4, next-themes (light/dark/system), Recharts, lucide icons | Modern, responsive, accessible |
| Extension | Chrome Manifest V3 | Save recruiters/companies/pages while browsing |

## Features

- **Resume intelligence**: PDF/DOCX upload, text extraction (unpdf, mammoth), AI extraction into a reusable profile (skills, education, experience, projects, achievements), editable.
- **Recruiter discovery**: domain search (Hunter + company site), person email finder, AI search for publicly listed hiring staff (names/titles/sources only). Every contact stores its source URLs, confidence and verification status.
- **Company intelligence**: AI web research with citations (summary, products, tech stack, news, hiring signals, talking points, careers page), AI/Hunter company discovery by role/industry/location, watchlist.
- **Opportunities**: live postings found via web search; only URLs actually visited are kept; skill-match score.
- **AI email generator**: email types (internship inquiry, job, referral request, informational, follow-up), 5 tones, custom instructions, regenerate, edit, save to Gmail Drafts. A post-generation **grounding check** flags numbers, links, emails or placeholders that don't appear in your profile.
- **Campaigns**: add contacts, bulk-generate, review queue, approve one/all, launch with send windows (timezone-aware), weekday-only, per-campaign and account-wide daily caps, human-like spacing, pause/resume/cancel.
- **Follow-ups**: configurable intervals, drafted for approval (or auto-send if the user opts in), threaded as replies, stop on any reply or bounce. Out-of-office replies don't stop them.
- **Unified inbox**: Gmail reply sync, AI classification (interested, interview, referral, needs info, rejected, out of office, unsubscribe, bounce), manual re-classification, AI suggested replies (with TODO markers instead of invented facts), reply in thread.
- **Recruiter CRM**: name, designation, company, email, source, verification, last contacted, email history, notes, follow-up date, status, tags; filters, bulk actions, CSV import/export.
- **Compliance**: do-not-contact list (address or domain), automatic opt-out on "please stop" replies, duplicate-outreach guard (no second first-touch within 30 days or across running campaigns), invalid/bounced addresses blocked, approval required before anything is sent.
- **Analytics dashboard**: discovered, verified, generated, sent, replies, positive, interviews, pending follow-ups, campaign performance, 30-day activity, reply breakdown.
- **Chrome extension**: popup to save a recruiter/company/page (prefilled from the user's text selection), optional one-click email draft, right-click "save selection as recruiter".

## Quick start (local)

```bash
cp .env.example .env            # fill in at least DATABASE_URL, ENCRYPTION_KEY, CRON_SECRET
npm install
npx prisma migrate dev          # creates tables
npm run dev                     # http://localhost:3000
npm run worker                  # in a second terminal: sends, syncs replies, follow-ups
```

Or everything in Docker: `docker compose up --build`.

The app runs without the optional keys; features that need them explain what's missing in the UI.

### Google OAuth / Gmail setup

1. Google Cloud Console → create a project → **APIs & Services → Library** → enable **Gmail API**.
2. **OAuth consent screen**: External, add scopes `gmail.send`, `gmail.compose`, `gmail.readonly`, `openid`, `email`, `profile`. While in *Testing*, add your Gmail addresses as test users.
3. **Credentials → Create OAuth client ID → Web application**. Redirect URIs:
   - `{APP_URL}/api/auth/google/callback`
   - `{APP_URL}/api/gmail/callback`
4. Put the client ID/secret in `.env`.
5. Before public launch, `gmail.readonly`/`gmail.compose` are *restricted* scopes: Google requires app verification and an annual security assessment (CASA). Plan for this (see docs/PLAN.md, Stage 8).

### Claude

Set `ANTHROPIC_API_KEY` (Claude Console → API keys). Calls use structured outputs, adaptive thinking with effort control, server-side web search/fetch for research, and server-side refusal fallbacks.

### Hunter.io (optional)

Set `HUNTER_API_KEY` for a workspace-wide key, or each user can paste their own in **Settings → Contact data provider** (stored AES-256-GCM encrypted).

### Transactional email (verification, password reset)

Set `SMTP_URL` (e.g. `smtps://user:pass@smtp.resend.com:465`, Postmark, SES, Mailgun…) and `MAIL_FROM`.
Without SMTP, emails are printed to the server log and email verification is not enforced, which is handy for local dev.
With SMTP configured, unverified accounts can use the app but cannot launch campaigns until they verify.

### Resume storage

`STORAGE_DRIVER=db` (default) keeps resume files in Postgres. For larger deployments set `STORAGE_DRIVER=s3` plus
`S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and for Cloudflare R2 / MinIO `S3_ENDPOINT`
(and `S3_FORCE_PATH_STYLE=true` for MinIO). Existing resumes stay readable after switching.

### Legal pages

`/privacy` (includes the Google API Services **Limited Use** disclosure Google requires for Gmail scopes) and `/terms`
are linked from the footer, sign-up and the app sidebar. Set `OPERATOR_NAME` and `SUPPORT_EMAIL`, use the
`/privacy` URL on the Google OAuth consent screen, and have both reviewed for your jurisdiction before launch.

### Scheduler and background jobs

- Long-running host: `npm run worker` runs the scheduler (default every 60 s) and the job queue (every 5 s).
- Serverless (Vercel): `vercel.json` calls `/api/cron/tick` every 5 minutes; set `CRON_SECRET` (Vercel sends it as a Bearer token).
- Any other cron: `curl -H "Authorization: Bearer $CRON_SECRET" $APP_URL/api/cron/tick`.
- Bulk AI drafting runs as a background job (Postgres queue, `FOR UPDATE SKIP LOCKED`). It starts immediately
  after the request, continues on the worker or the next cron tick, survives restarts and can be stopped from the
  campaign page.

### Monitoring

- `GET /api/health` returns 200 when the database answers; `?strict=1` also requires the scheduler to have run in
  the last 15 minutes and no stuck jobs (503 otherwise). Point an uptime monitor at the strict URL.
- Logs are one JSON object per line in production (`LOG_LEVEL`, `LOG_FORMAT=json`), ready for any log drain.

### Chrome extension

1. `chrome://extensions` → enable Developer mode → **Load unpacked** → select the `extension/` folder.
2. In HireReach: **Settings → Chrome extension → New key**.
3. Extension options: paste your HireReach URL and the key, then **Save & test**.

The extension only reads the page URL, title, site name and the text you've selected, and only when you open it. It does not scrape pages.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run worker` | Background scheduler |
| `npm test` | Unit tests, plus database integration tests when `DATABASE_URL` is set (Vitest) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:dev` / `db:migrate` | Prisma migrations (dev / deploy) |

## Project layout

```
prisma/schema.prisma        data model (users, sessions, resumes, profiles, companies, contacts,
                            campaigns, messages, threads, do-not-contact, activity, API keys)
src/lib/ai/                 Claude: resume parsing, email writer + grounding check, research, inbox
src/lib/discovery/          Hunter.io client, company-site crawler, MX checks
src/lib/outreach/           engine (generate/approve/schedule/send/follow-up/sync), compliance, scheduling
src/lib/google.ts           OAuth, Gmail send/drafts, MIME builder, message parsing
src/app/api/**              REST endpoints (also used by the Chrome extension)
src/app/(app)/**            authenticated app pages
src/components/             UI kit, app shell, message editor
src/lib/jobs.ts             Postgres job queue (bulk AI drafting)
src/lib/storage.ts          resume storage (Postgres or S3/R2/MinIO)
src/lib/ratelimit.ts        Postgres fixed-window rate limiter
scripts/worker.ts           scheduler + job loops
extension/                  Chrome MV3 extension
tests/                      unit + database integration tests
.github/workflows/ci.yml    CI: migrate, typecheck, lint, test, build against Postgres 16
docs/PLAN.md                staged implementation plan
```

## Security notes

- OAuth refresh/access tokens and third-party keys are encrypted at rest (AES-256-GCM, `ENCRYPTION_KEY`).
- Sessions and API keys are stored only as SHA-256 hashes.
- Every query is scoped by `userId`; route handlers go through a single `authed()` wrapper.
- Extension API accepts Bearer keys only (no cookies), CORS limited to `chrome-extension://` origins.
- Account deletion cascades all user data (and removes stored resume files).
- Rate limits (Postgres-backed, multi-instance safe) on login, signup, password reset, AI and discovery endpoints.
- Password reset and email verification tokens are single-use, hashed, and expire (1 h / 48 h); a reset signs out every session.
