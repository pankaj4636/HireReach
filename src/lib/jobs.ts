import type { Job, Prisma } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./api";
import { log } from "./log";
import { generateForCampaignContact } from "./outreach/engine";

/**
 * Postgres-backed background jobs.
 *
 * Long-running work (e.g. writing 300 personalised emails) is queued here instead of
 * being done inside one HTTP request. Jobs are claimed with FOR UPDATE SKIP LOCKED so
 * any number of workers / cron invocations can run side by side, and a job whose
 * worker died is picked up again once its lock goes stale.
 */

export type JobKind = "generate_campaign";
type GeneratePayload = { campaignId: string; ids: string[]; regenerate: boolean };

const STALE_LOCK_MIN = 10;
const MAX_ATTEMPTS = 5;
const CONCURRENCY = 4;

export function publicJob(j: Job) {
  return {
    id: j.id,
    kind: j.kind,
    status: j.status,
    total: j.total,
    done: j.done,
    failed: j.failed,
    lastError: j.lastError,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
  };
}

/** Queue draft generation for a campaign. Re-uses an unfinished job for the same campaign. */
export async function enqueueCampaignGeneration(userId: string, campaignId: string, regenerate = false) {
  const existing = await db.job.findFirst({
    where: { userId, kind: "generate_campaign", status: { in: ["QUEUED", "RUNNING"] }, payload: { path: ["campaignId"], equals: campaignId } },
  });
  if (existing) return existing;

  const targets = await db.campaignContact.findMany({
    where: { campaignId, campaign: { userId }, status: regenerate ? { in: ["PENDING", "DRAFTED", "APPROVED", "FAILED"] } : "PENDING" },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  if (!targets.length) throw new HttpError(400, "No contacts need drafts in this campaign");
  const payload: GeneratePayload = { campaignId, ids: targets.map((t) => t.id), regenerate };
  return db.job.create({
    data: { userId, kind: "generate_campaign", payload: payload as unknown as Prisma.InputJsonValue, total: targets.length },
  });
}

export async function cancelJob(userId: string, jobId: string) {
  const r = await db.job.updateMany({ where: { id: jobId, userId, status: { in: ["QUEUED", "RUNNING"] } }, data: { status: "CANCELLED" } });
  if (!r.count) throw new HttpError(409, "Job is not running");
}

/** Atomically claim the next runnable job (or a stale one whose worker disappeared). */
async function claim(jobId?: string): Promise<Job | null> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "Job" SET "status" = 'RUNNING', "lockedAt" = now(), "attempts" = "attempts" + 1, "updatedAt" = now()
    WHERE "id" = (
      SELECT "id" FROM "Job"
      WHERE (${jobId ?? null}::text IS NULL OR "id" = ${jobId ?? null}::text)
        AND (("status" = 'QUEUED' AND "runAfter" <= now())
          OR ("status" = 'RUNNING' AND "lockedAt" < now() - make_interval(mins => ${STALE_LOCK_MIN}::int)))
      ORDER BY "createdAt"
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING "id"`;
  if (!rows.length) return null;
  return db.job.findUnique({ where: { id: rows[0].id } });
}

async function runGenerate(job: Job, deadline: number): Promise<"done" | "yield" | "cancelled"> {
  const p = job.payload as unknown as GeneratePayload;
  let cursor = job.done + job.failed;
  while (cursor < p.ids.length) {
    if (Date.now() > deadline) return "yield";
    const fresh = await db.job.findUnique({ where: { id: job.id }, select: { status: true } });
    if (fresh?.status !== "RUNNING") return "cancelled";

    const batch = p.ids.slice(cursor, cursor + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async (id) => {
        try {
          const cc = await db.campaignContact.findUnique({ where: { id }, select: { status: true } });
          // skip contacts that were removed or already handled since the job was queued
          if (!cc || (!p.regenerate && cc.status !== "PENDING")) return { ok: true };
          await generateForCampaignContact(job.userId, id);
          return { ok: true };
        } catch (e) {
          return { ok: false, error: (e as Error).message };
        }
      }),
    );
    const ok = results.filter((r) => r.ok).length;
    const bad = results.filter((r) => !r.ok);
    cursor += batch.length;
    await db.job.update({
      where: { id: job.id },
      data: {
        done: { increment: ok },
        failed: { increment: bad.length },
        lockedAt: new Date(), // heartbeat
        ...(bad.length ? { lastError: bad[0].error?.slice(0, 500) } : {}),
      },
    });
  }
  return "done";
}

/**
 * Process queued jobs until `budgetMs` is used up. Safe to call concurrently.
 * Pass `jobId` to work on one specific job (used to start a job right after enqueueing).
 */
export async function runJobs({ budgetMs = 50_000, jobId }: { budgetMs?: number; jobId?: string } = {}) {
  const deadline = Date.now() + budgetMs;
  const summary = { processed: 0, completed: 0, failed: 0 };
  while (Date.now() < deadline) {
    const job = await claim(jobId);
    if (!job) break;
    summary.processed++;
    try {
      const outcome = job.kind === "generate_campaign" ? await runGenerate(job, deadline) : (() => { throw new Error(`Unknown job kind ${job.kind}`); })();
      if (outcome === "done") {
        await db.job.update({ where: { id: job.id }, data: { status: "DONE", lockedAt: null } });
        summary.completed++;
        log.info("job.done", { jobId: job.id, kind: job.kind });
      } else if (outcome === "yield") {
        // out of time: hand it back so the next tick continues where we stopped
        await db.job.updateMany({ where: { id: job.id, status: "RUNNING" }, data: { status: "QUEUED", lockedAt: null, attempts: 0 } });
      }
    } catch (e) {
      const msg = (e as Error).message.slice(0, 500);
      const giveUp = job.attempts >= MAX_ATTEMPTS;
      await db.job.update({
        where: { id: job.id },
        data: giveUp
          ? { status: "FAILED", lastError: msg, lockedAt: null }
          : { status: "QUEUED", lastError: msg, lockedAt: null, runAfter: new Date(Date.now() + 2 ** job.attempts * 15_000) },
      });
      summary.failed++;
      log.error("job.error", { jobId: job.id, kind: job.kind, attempt: job.attempts, giveUp, error: msg });
    }
    if (jobId) break;
  }
  return summary;
}
