import { z } from "zod";
import { authed, parseBody } from "@/lib/api";
import { setCampaignStatus } from "@/lib/outreach/engine";

const Body = z.object({ status: z.enum(["PAUSED", "ACTIVE", "CANCELLED", "COMPLETED"]) });

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const { status } = await parseBody(req, Body);
  await setCampaignStatus(user.id, params.id, status);
  return { ok: true };
});
