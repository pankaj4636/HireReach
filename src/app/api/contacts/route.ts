import { db } from "@/lib/db";
import { authed, parseBody } from "@/lib/api";
import { ContactInput, contactWhere, saveContact } from "@/lib/contacts";
import { logActivity } from "@/lib/activity";

export const GET = authed(async ({ req, user }) => {
  const url = new URL(req.url);
  return db.contact.findMany({
    where: contactWhere(user.id, url),
    include: { company: { select: { id: true, name: true, domain: true } } },
    orderBy: { updatedAt: "desc" },
    take: Math.min(Number(url.searchParams.get("limit") ?? 500), 2000),
  });
});

export const POST = authed(async ({ req, user }) => {
  const body = await parseBody(req, ContactInput);
  const { contact, created } = await saveContact(user.id, body);
  if (created) await logActivity(user.id, "contact.created", `Added ${contact.fullName}`, { contactId: contact.id });
  return contact;
});
