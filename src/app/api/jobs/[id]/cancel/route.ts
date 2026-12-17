import { authed } from "@/lib/api";
import { cancelJob } from "@/lib/jobs";

export const POST = authed<{ id: string }>(async ({ user, params }) => {
  await cancelJob(user.id, params.id);
  return { ok: true };
});
