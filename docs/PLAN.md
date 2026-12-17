# HireReach: stage-by-stage implementation plan

Status key: ✅ built in this codebase · 🔜 next · 🗺️ later

## Guiding decisions

1. **One deployable app.** Next.js App Router for UI + API, Postgres via Prisma, plus a tiny worker. Easy to run locally, on a VPS (Docker Compose) or on Vercel + a managed Postgres.
2. **Never fabricate.** Contact emails only come from a licensed provider (Hunter.io, with its source URLs), the company's own public pages, CSV imports, the extension (user-entered), or manual entry. AI may find *names and titles* with source links, never emails. AI emails are constrained to the user's profile and cited research, then checked by a grounding guardrail.
3. **Human in the loop.** Nothing is sent without approval. Follow-ups need approval unless the user explicitly turns on auto-send per campaign.
4. **Deliverability and policy first.** Mail goes through the user's own Gmail, in business hours, with daily caps, spacing, duplicate protection, bounce handling and a do-not-contact list.
5. **No scraping of platforms that forbid it.** LinkedIn and similar sites are not crawled. The extension only sends what the user selects or types.

---

## Stage 1: Foundations ✅
- Next.js 15 + TypeScript + Tailwind v4, light/dark/system themes, responsive app shell.
- Postgres schema and migrations (Prisma).
- Auth: email/password + Google sign-in, DB sessions, route protection middleware.
- Security primitives: AES-256-GCM secret encryption, hashed sessions/API keys, `authed()` API wrapper with uniform errors.

## Stage 2: Candidate profile ✅
- Resume upload (PDF/DOCX, 5 MB), text extraction, primary resume selection, download.
- Claude structured extraction → profile (skills, education, experience, projects, achievements, links, suggested roles); keyword fallback without AI.
- Editable profile and career preferences (roles, locations, industries, job types). Onboarding wizard.

## Stage 3: Discovery and company intelligence ✅
- Company discovery by role/industry/location (Claude web search with source URLs, or Hunter Discover).
- Recruiter search at a domain: Hunter domain search (recruiting/HR filter) + robots.txt-aware crawl of the company's own contact/careers/about pages. Source URLs, confidence, verification on every row.
- Email Finder for a named person (Hunter), email verification (Hunter verifier or MX check).
- AI company research with citations, careers page detection, talking points; AI search for publicly listed hiring staff (names/titles only).
- Opportunities: live postings via web search, grounded URLs only, skill match score, saved/applied/archived.

## Stage 4: Recruiter CRM ✅
- Contacts with all required fields, tags, statuses, follow-up dates, notes, sources, email history, activity timeline.
- Filters, search, bulk tag/status/do-not-contact/delete, CSV import with flexible header mapping, CSV export.

## Stage 5: AI email generation ✅
- Email types × tones × custom instructions, personalised per recipient role and company research.
- Grounding check (numbers, links, emails, placeholders) shown as warnings before approval.
- Edit, regenerate, discard, save to Gmail Drafts, one-off compose from a contact page.

## Stage 6: Gmail integration and sending ✅
- Incremental Google OAuth with least-privilege Gmail scopes, encrypted tokens, automatic refresh, revoke on disconnect.
- RFC 822 MIME builder (UTF-8 headers, resume attachment, In-Reply-To/References threading).
- Atomic claim before send (no double sends), DNC/duplicate/invalid checks at send time, account-wide daily cap.

## Stage 7: Campaigns, follow-ups, inbox, analytics ✅
- Campaign lifecycle (draft → active ↔ paused → completed/cancelled), bulk generate, approve all, timezone-aware send windows, weekday skipping, per-day caps, jittered spacing.
- Follow-up scheduler (configurable days), approval or opt-in auto-send, stops on reply/bounce/opt-out, ignores out-of-office.
- Gmail reply sync (worker every ~4 min/user), AI + rule classification, CRM status sync, automatic opt-out → DNC.
- Unified inbox with suggested replies and in-thread sending.
- Analytics dashboard and campaign performance.
- Chrome MV3 extension (popup + context menu + options).

---

## Stage 8: Launch hardening ✅ (code) · ⏳ (Google verification)
- ✅ Rate limiting on auth, AI and discovery endpoints (Postgres fixed windows, works across instances).
- ✅ Email verification + password reset (SMTP via nodemailer; single-use hashed tokens; reset revokes all sessions; launching campaigns requires a verified email when SMTP is configured).
- ✅ Background generation for large campaigns: Postgres job queue with `SKIP LOCKED` claims, progress polling, resume after restarts, cancel.
- ✅ Observability: structured JSON logs, worker/cron heartbeat, `/api/health` (strict mode for uptime monitors).
- ✅ Privacy policy (with Google API Limited Use disclosure) and terms, linked from footer, sign-up and the app.
- ✅ Resume storage abstraction: Postgres by default, S3 / Cloudflare R2 / MinIO with `STORAGE_DRIVER=s3`.
- ✅ CI: GitHub Actions running migrations, typecheck, lint, unit + database integration tests and a production build.
- ⏳ **Google verification** (operator task): domain verification, OAuth app verification and the CASA security assessment for restricted Gmail scopes. Until then, run in *Testing* mode (≤100 test users).
- Later: per-user monthly AI quota, Sentry, Playwright E2E against a Gmail test account, recorded-fixture contract tests for Hunter/Gmail.

## Stage 9: Product depth 🗺️
- Gmail push notifications (Pub/Sub `watch`) for instant reply detection instead of polling.
- A/B subject lines and per-template reply-rate analytics.
- Additional licensed data providers behind the same interface (e.g. Apollo, Snov.io) with per-provider credit tracking.
- Outlook / Microsoft 365 sending via Microsoft Graph.
- Referral workflow: track who referred you, thank-you reminders, interview pipeline board.
- Job-description-aware emails (paste a JD → tailor the pitch to its requirements).
- Team/mentor sharing (career-centre accounts), billing (Stripe) with free/pro tiers.

## Stage 10: Scale 🗺️
- Split worker into queue-based jobs (pg-boss/BullMQ) with per-user concurrency.
- Read replicas for analytics, materialised daily stats.
- Multi-region deployment and data-residency options.
