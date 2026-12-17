import { headers } from "next/headers";
import { db } from "./db";
import { HttpError } from "./api";

/**
 * Postgres-backed fixed-window limiter: works across instances without Redis.
 * Returns remaining requests, throws 429 when the limit is exceeded.
 */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<number> {
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / (windowSec * 1000)) * windowSec * 1000);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 1);
  if (count > limit) {
    const retry = Math.ceil((windowStart.getTime() + windowSec * 1000 - now) / 1000);
    throw new HttpError(429, `Too many requests. Try again in ${retry > 90 ? `${Math.ceil(retry / 60)} minutes` : `${retry} seconds`}.`);
  }
  // opportunistic cleanup of old windows (~1% of calls)
  if (Math.random() < 0.01) db.rateLimit.deleteMany({ where: { windowStart: { lt: new Date(now - 2 * 86400_000) } } }).catch(() => {});
  return limit - count;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}

/** Named budgets so limits live in one place. */
export const LIMITS = {
  login: { limit: 10, window: 15 * 60 }, // per IP+email
  signup: { limit: 5, window: 60 * 60 }, // per IP
  passwordReset: { limit: 5, window: 60 * 60 },
  aiWrite: { limit: 120, window: 60 * 60 }, // per user: email generation / replies
  aiResearch: { limit: 30, window: 60 * 60 }, // per user: web research calls
  discovery: { limit: 60, window: 60 * 60 }, // per user: provider lookups
  import: { limit: 20, window: 60 * 60 },
} as const;

export function limitUser(userId: string, name: keyof typeof LIMITS) {
  const l = LIMITS[name];
  return rateLimit(`${name}:${userId}`, l.limit, l.window);
}
