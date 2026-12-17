import { db } from "@/lib/db";
import { authed, notFound } from "@/lib/api";
import { approveMessages, sendMessageNow } from "@/lib/outreach/engine";

/** Explicit "Send now" from the review screen: the click itself is the user's approval. */
export const POST = authed<{ id: string }>(async ({ user, params }) => {
  const m = await db.emailMessage.findFirst({ where: { id: params.id, userId: user.id } });
  if (!m) notFound("Message");
  if (m.status === "PENDING_APPROVAL" || m.status === "DRAFT" || m.status === "FAILED") {
    if (m.status === "FAILED") await db.emailMessage.update({ where: { id: m.id }, data: { status: "PENDING_APPROVAL" } });
    await approveMessages(user.id, [m.id]);
  }
  const fresh = await db.emailMessage.findUniqueOrThrow({ where: { id: m.id } });
  if (fresh.status === "SENT") return fresh;
  return sendMessageNow(user.id, m.id);
});
