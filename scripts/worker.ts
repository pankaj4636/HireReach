/**
 * Background worker. Run alongside the web app:  npm run worker
 *  - scheduler loop (every WORKER_INTERVAL_MS, default 60s): sends scheduled emails,
 *    syncs Gmail replies, creates follow-ups
 *  - job loop (every 5s): background jobs such as bulk AI draft generation
 * Alternatively, point any cron at POST /api/cron/tick with the CRON_SECRET bearer token.
 */
import { tick } from "../src/lib/outreach/engine";
import { runJobs } from "../src/lib/jobs";
import { heartbeat } from "../src/lib/health";
import { log } from "../src/lib/log";
import { db } from "../src/lib/db";

const INTERVAL = Number(process.env.WORKER_INTERVAL_MS ?? 60_000);
const JOB_INTERVAL = 5_000;
let stopping = false;

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function schedulerLoop() {
  while (!stopping) {
    const started = Date.now();
    try {
      const r = await tick();
      await heartbeat("worker");
      if (!("skipped" in r) && (r.sent || r.replies || r.followUps || r.failed)) log.info("tick", r);
    } catch (e) {
      log.error("tick.failed", { error: (e as Error).message });
    }
    await sleep(Math.max(1000, INTERVAL - (Date.now() - started)));
  }
}

async function jobLoop() {
  while (!stopping) {
    try {
      const r = await runJobs({ budgetMs: 55_000 });
      if (r.processed) log.info("jobs", r);
    } catch (e) {
      log.error("jobs.failed", { error: (e as Error).message });
    }
    await sleep(JOB_INTERVAL);
  }
}

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => (stopping = true));
log.info("worker.started", { intervalSec: INTERVAL / 1000 });
Promise.all([schedulerLoop(), jobLoop()]).finally(() => db.$disconnect());
