import { db } from "./db";

/**
 * Worker liveness. The worker (or cron) stamps a row in the Lease table each run;
 * /api/health reports how long ago that was so uptime monitors can alert on a dead worker.
 */
export async function heartbeat(name: "worker" | "cron") {
  const key = `heartbeat:${name}`;
  await db.lease.upsert({ where: { key }, create: { key, until: new Date() }, update: { until: new Date() } });
}

export async function healthReport() {
  const started = Date.now();
  let database = "ok";
  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = "down";
  }
  const dbLatencyMs = Date.now() - started;
  if (database !== "ok") return { ok: false, database, dbLatencyMs };

  const beats = await db.lease.findMany({ where: { key: { in: ["heartbeat:worker", "heartbeat:cron"] } } });
  const last = beats.reduce<Date | null>((a, b) => (!a || b.until > a ? b.until : a), null);
  const schedulerAgeSec = last ? Math.round((Date.now() - last.getTime()) / 1000) : null;
  const [queuedJobs, stuckJobs, dueMessages] = await Promise.all([
    db.job.count({ where: { status: "QUEUED" } }),
    db.job.count({ where: { status: "RUNNING", lockedAt: { lt: new Date(Date.now() - 15 * 60_000) } } }),
    db.emailMessage.count({ where: { status: "SCHEDULED", scheduledFor: { lt: new Date(Date.now() - 15 * 60_000) } } }),
  ]);
  // scheduler is considered healthy if it ran in the last 15 minutes (cron runs every 5)
  const scheduler = schedulerAgeSec === null ? "never_ran" : schedulerAgeSec < 15 * 60 ? "ok" : "stale";
  return {
    ok: scheduler === "ok" && stuckJobs === 0,
    database,
    dbLatencyMs,
    scheduler,
    schedulerAgeSec,
    queuedJobs,
    stuckJobs,
    overdueMessages: dueMessages,
  };
}
