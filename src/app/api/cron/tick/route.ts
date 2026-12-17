import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { errorResponse, json } from "@/lib/api";
import { tick } from "@/lib/outreach/engine";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Scheduler entrypoint for Vercel Cron / any external cron. Protected by CRON_SECRET. */
async function handler(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.cronSecret || !safeEqual(auth, `Bearer ${env.cronSecret}`)) return json({ error: "Unauthorized" }, 401);
  try {
    return json(await tick());
  } catch (e) {
    return errorResponse(e);
  }
}
export const GET = handler;
export const POST = handler;
