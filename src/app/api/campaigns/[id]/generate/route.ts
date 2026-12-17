import { z } from "zod";
import { db } from "@/lib/db";
import { authed, HttpError, notFound, parseBody } from "@/lib/api";
import { env } from "@/lib/env";
import { after } from "next/server";
import { generateForCampaignContact } from "@/lib/outreach/engine";
import { enqueueCampaignGeneration, publicJob, runJobs } from "@/lib/jobs";

export const maxDuration = 300;

const Body = z.object({ campaignContactIds: z.array(z.string()).optional(), regenerate: z.boolean().default(false), background: z.boolean().default(false) });

/** Generate personalised drafts (status PENDING_APPROVAL) for contacts in this campaign. */
export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, Body);
  const campaign = await db.campaign.findFirst({ where: { id: params.id, userId: user.id } });
  if (!campaign) notFound("Campaign");

  // Whole-campaign generation runs as a background job: survives tab closes and request
  // timeouts, and the client polls /api/jobs/:id for progress.
  if (body.background && !body.campaignContactIds) {
    if (!env.anthropicConfigured) throw new HttpError(400, "AI is not configured on this server");
    const job = await enqueueCampaignGeneration(user.id, campaign.id, body.regenerate);
    // start right away instead of waiting for the next worker/cron tick
    after(() => runJobs({ jobId: job.id, budgetMs: (maxDuration - 20) * 1000 }).catch(() => undefined));
    return { job: publicJob(job) };
  }
  const targets = await db.campaignContact.findMany({
    where: {
      campaignId: campaign.id,
      id: body.campaignContactIds ? { in: body.campaignContactIds } : undefined,
      status: body.regenerate ? { in: ["PENDING", "DRAFTED", "APPROVED", "FAILED"] } : "PENDING",
    },
    take: 25, // bounded per request; the UI loops until done
  });
  const results: { id: string; ok: boolean; error?: string }[] = [];
  // modest concurrency keeps latency down without tripping rate limits
  const queue = [...targets];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let t = queue.shift(); t; t = queue.shift()) {
        try {
          await generateForCampaignContact(user.id, t.id);
          results.push({ id: t.id, ok: true });
        } catch (e) {
          results.push({ id: t.id, ok: false, error: (e as Error).message });
        }
      }
    }),
  );
  const remaining = await db.campaignContact.count({ where: { campaignId: campaign.id, status: "PENDING" } });
  return { generated: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok), remaining: body.campaignContactIds ? 0 : remaining };
});
