import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { contactWhere } from "@/lib/contacts";
import { PageHeader } from "@/components/ui";
import { ContactsTable, ContactsToolbar } from "./contacts-client";

export const metadata = { title: "Recruiter CRM" };

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const url = new URL(`http://x/?${new URLSearchParams(sp)}`);
  const [contacts, campaigns, tags] = await Promise.all([
    db.contact.findMany({ where: contactWhere(user.id, url), include: { company: { select: { id: true, name: true } } }, orderBy: { updatedAt: "desc" }, take: 1000 }),
    db.campaign.findMany({ where: { userId: user.id, status: { in: ["DRAFT", "ACTIVE", "PAUSED"] } }, select: { id: true, name: true }, orderBy: { createdAt: "desc" } }),
    db.$queryRaw<{ tag: string }[]>`SELECT DISTINCT unnest(tags) AS tag FROM "Contact" WHERE "userId" = ${user.id} ORDER BY 1`,
  ]);
  return (
    <>
      <PageHeader title="Recruiter CRM" description="Every recruiter relationship: where they came from, what you sent, and what happens next." />
      <ContactsToolbar filters={sp} tags={tags.map((t) => t.tag)} />
      <ContactsTable
        campaigns={campaigns}
        contacts={contacts.map((c) => ({
          id: c.id,
          fullName: c.fullName,
          title: c.title,
          email: c.email,
          emailStatus: c.emailStatus,
          status: c.status,
          source: c.source,
          company: c.company,
          lastContactedAt: c.lastContactedAt?.toISOString() ?? null,
          nextFollowUpAt: c.nextFollowUpAt?.toISOString() ?? null,
          tags: c.tags,
        }))}
      />
    </>
  );
}
