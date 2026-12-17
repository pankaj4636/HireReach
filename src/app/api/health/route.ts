import { json } from "@/lib/api";
import { healthReport } from "@/lib/health";

export const dynamic = "force-dynamic";

/**
 * Health check for uptime monitors / load balancers.
 * 200 when the database answers (add ?strict=1 to also require a live scheduler), 503 otherwise.
 * Exposes counts only, no user data.
 */
export async function GET(req: Request) {
  const strict = new URL(req.url).searchParams.get("strict") === "1";
  const report = await healthReport();
  const healthy = report.database === "ok" && (!strict || report.ok);
  return json({ status: healthy ? "ok" : "degraded", ...report }, healthy ? 200 : 503);
}
