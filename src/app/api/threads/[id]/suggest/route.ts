import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, notFound } from "@/lib/api";
import { suggestReply } from "@/lib/ai/inbox";

export const maxDuration = 120;

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  await limitUser(user.id, "aiWrite");
  const { instruction } = (await req.json().catch(() => ({}))) as { instruction?: string };
  const t = await db.emailThread.findFirst({
    where: { id: params.id, userId: user.id },
    include: { messages: { where: { status: { in: ["SENT", "RECEIVED"] } }, orderBy: { createdAt: "asc" } } },
  });
  if (!t) notFound("Conversation");
  const profile = await db.candidateProfile.findUnique({ where: { userId: user.id } });
  return suggestReply({
    candidateName: profile?.fullName ?? user.name ?? "",
    profileSummary: [profile?.headline, profile?.summary, profile?.skills.slice(0, 15).join(", ")].filter(Boolean).join(" | "),
    thread: t.messages.map((m) => ({ direction: m.direction, from: m.fromEmail ?? "", body: m.bodyText })),
    instruction,
  });
});
