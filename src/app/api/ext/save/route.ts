import { z } from "zod";
import { authed, parseBody } from "@/lib/api";
import { saveContact } from "@/lib/contacts";
import { upsertCompany } from "@/lib/companies";
import { composeForContact } from "@/lib/outreach/compose";
import { logActivity } from "@/lib/activity";
import { env } from "@/lib/env";
import { db } from "@/lib/db";

export const maxDuration = 120;

const Body = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("contact"),
    fullName: z.string().trim().min(1).max(200),
    title: z.string().max(200).optional(),
    email: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
    companyName: z.string().max(200).optional(),
    companyDomain: z.string().max(200).optional(),
    linkedinUrl: z.string().max(500).optional(),
    pageUrl: z.string().max(1000),
    notes: z.string().max(5000).optional(),
    generateEmail: z.boolean().default(false),
  }),
  z.object({
    type: z.literal("company"),
    name: z.string().trim().min(1).max(200),
    domain: z.string().max(200).optional(),
    careersUrl: z.string().max(1000).optional(),
    pageUrl: z.string().max(1000),
    notes: z.string().max(5000).optional(),
    watchlist: z.boolean().default(true),
  }),
  z.object({ type: z.literal("page"), title: z.string().max(300), pageUrl: z.string().max(1000), notes: z.string().max(5000).optional() }),
]);

/**
 * Chrome extension endpoint. The extension only sends what the user typed or explicitly
 * selected on the page; it never scrapes pages automatically.
 */
export const POST = authed(async ({ req, user }) => {
  const b = await parseBody(req, Body);
  if (b.type === "contact") {
    const { contact, created } = await saveContact(user.id, {
      fullName: b.fullName,
      title: b.title || null,
      email: b.email || null,
      companyName: b.companyName || null,
      companyDomain: b.companyDomain || null,
      linkedinUrl: b.linkedinUrl || null,
      notes: b.notes || null,
      source: "EXTENSION",
      sourceUrls: [b.pageUrl],
    });
    await logActivity(user.id, "contact.extension", `${created ? "Saved" : "Updated"} ${contact.fullName} from the browser extension`, { contactId: contact.id });
    let draftId: string | null = null;
    if (b.generateEmail && contact.email && env.anthropicConfigured) draftId = (await composeForContact(user.id, { contactId: contact.id })).id;
    return { ok: true, contactId: contact.id, created, draftId, url: `${env.appUrl}/contacts/${contact.id}` };
  }
  if (b.type === "company") {
    const c = await upsertCompany(user.id, {
      name: b.name,
      domain: b.domain || null,
      careersUrl: b.careersUrl || null,
      notes: b.notes || null,
      watchlisted: b.watchlist,
      source: "EXTENSION",
      sourceUrl: b.pageUrl,
    });
    return { ok: true, companyId: c.id, url: `${env.appUrl}/companies/${c.id}` };
  }
  await db.activity.create({ data: { userId: user.id, type: "page.saved", message: `Saved page: ${b.title}`, meta: { url: b.pageUrl, notes: b.notes ?? null } } });
  return { ok: true };
});
