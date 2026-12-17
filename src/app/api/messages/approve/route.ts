import { z } from "zod";
import { authed, parseBody } from "@/lib/api";
import { approveMessages } from "@/lib/outreach/engine";

const Body = z.object({ ids: z.array(z.string()).min(1).max(1000) });

export const POST = authed(async ({ req, user }) => {
  const { ids } = await parseBody(req, Body);
  return { approved: await approveMessages(user.id, ids) };
});
