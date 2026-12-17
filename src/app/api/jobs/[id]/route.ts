import { db } from "@/lib/db";
import { authed, notFound } from "@/lib/api";
import { publicJob } from "@/lib/jobs";

export const dynamic = "force-dynamic";

/** Poll a background job's progress. */
export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const job = await db.job.findFirst({ where: { id: params.id, userId: user.id } });
  if (!job) notFound("Job");
  return { job: publicJob(job) };
});
