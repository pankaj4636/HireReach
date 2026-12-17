/**
 * Background worker: sends scheduled emails, syncs Gmail replies, creates follow-ups.
 * Run alongside the web app:  npm run worker
 * (Alternatively, point any cron at POST /api/cron/tick with the CRON_SECRET bearer token.)
 */
import { tick } from "../src/lib/outreach/engine";
import { db } from "../src/lib/db";

const INTERVAL = Number(process.env.WORKER_INTERVAL_MS ?? 60_000);
let stopping = false;

async function loop() {
  while (!stopping) {
    const started = Date.now();
    try {
      const r = await tick();
      if (!("skipped" in r) && (r.sent || r.replies || r.followUps || r.failed)) console.log(new Date().toISOString(), "tick", r);
    } catch (e) {
      console.error("tick failed", e);
    }
    await new Promise((res) => setTimeout(res, Math.max(1000, INTERVAL - (Date.now() - started))));
  }
  await db.$disconnect();
}

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => (stopping = true));
console.log(`HireReach worker started (every ${INTERVAL / 1000}s)`);
loop();
