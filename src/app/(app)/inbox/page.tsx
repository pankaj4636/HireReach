import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui";
import { InboxClient } from "./inbox-client";

export const metadata = { title: "Inbox" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ thread?: string; category?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [threads, gmail] = await Promise.all([
    db.emailThread.findMany({
      where: { userId: user.id, category: (sp.category as never) || undefined },
      include: {
        contact: { select: { id: true, fullName: true, title: true, company: { select: { name: true } } } },
        messages: { where: { status: { in: ["SENT", "RECEIVED"] } }, orderBy: { createdAt: "desc" }, take: 1, select: { bodyText: true, direction: true } },
      },
      orderBy: [{ hasReply: "desc" }, { lastMessageAt: "desc" }],
      take: 300,
    }),
    db.gmailAccount.findUnique({ where: { userId: user.id } }),
  ]);
  return (
    <>
      <PageHeader title="Inbox" description="All recruiter conversations, sorted and classified automatically." />
      <InboxClient
        initialThreadId={sp.thread ?? null}
        category={sp.category ?? ""}
        gmailConnected={gmail?.status === "connected"}
        lastSyncedAt={gmail?.lastSyncedAt?.toISOString() ?? null}
        aiEnabled={env.anthropicConfigured}
        threads={threads.map((t) => ({
          id: t.id,
          subject: t.subject,
          unread: t.unread,
          hasReply: t.hasReply,
          category: t.category,
          lastMessageAt: t.lastMessageAt.toISOString(),
          contact: t.contact ? { id: t.contact.id, fullName: t.contact.fullName, title: t.contact.title, company: t.contact.company?.name ?? null } : null,
          preview: t.messages[0]?.bodyText.slice(0, 140) ?? "",
          lastDirection: t.messages[0]?.direction ?? "OUTBOUND",
        }))}
      />
    </>
  );
}
