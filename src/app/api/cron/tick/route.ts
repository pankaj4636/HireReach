import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { errorResponse, json } from "@/lib/api";
import { tick } from "@/lib/outreach/engine";
import { runJobs } from "@/lib/jobs";
import { heartbeat } from "@/lib/health";
import { log } from "@/lib/log";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Scheduler entrypoint for Vercel Cron / any external cron. Protected by CRON_SECRET. */
async function handler(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.cronSecret || !safeEqual(auth, `Bearer ${env.cronSecret}`)) return json({ error: "Unauthorized" }, 401);
  const started = Date.now();
  try {
    const scheduler = await tick();
    await heartbeat("cron");
    // spend the rest of this invocation on background jobs (leave headroom before maxDuration)
    const jobs = await runJobs({ budgetMs: Math.max(5_000, (maxDuration - 30) * 1000 - (Date.now() - started)) });
    log.info("cron.tick", { scheduler, jobs, ms: Date.now() - started });
    return json({ scheduler, jobs });
  } catch (e) {
    log.error("cron.failed", { error: (e as Error).message });
    return errorResponse(e);
  }
}
export const GET = handler;
export const POST = handler;
