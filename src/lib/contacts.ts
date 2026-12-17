import { z } from "zod";
import type { Contact, ContactStatus, DataSource, EmailStatus, Prisma } from "@prisma/client";
import { db } from "./db";
import { EMAIL_RE, emailDomain, normalizeDomain, normalizeEmail, splitName } from "./utils";
import { isDoNotContact } from "./outreach/compliance";

const FREEMAIL = /^(gmail|yahoo|outlook|hotmail|icloud|proton|protonmail|aol|live|msn)\./;

export const ContactInput = z.object({
  fullName: z.string().trim().min(1).max(200),
  firstName: z.string().trim().max(100).nullable().optional(),
  lastName: z.string().trim().max(100).nullable().optional(),
  title: z.string().trim().max(200).nullable().optional(),
  department: z.string().trim().max(100).nullable().optional(),
  seniority: z.string().trim().max(60).nullable().optional(),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === "" || EMAIL_RE.test(v), "Invalid email")
    .nullable()
    .optional(),
  emailStatus: z.enum(["UNVERIFIED", "VALID", "ACCEPT_ALL", "RISKY", "INVALID", "UNKNOWN"]).optional(),
  confidence: z.number().int().min(0).max(100).nullable().optional(),
  linkedinUrl: z.string().trim().max(500).nullable().optional(),
  location: z.string().trim().max(160).nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  source: z.enum(["MANUAL", "CSV", "HUNTER", "WEBSITE", "AI_RESEARCH", "EXTENSION"]).optional(),
  sourceUrls: z.array(z.string().max(1000)).max(10).optional(),
  companyId: z.string().nullable().optional(),
  companyName: z.string().trim().max(200).nullable().optional(),
  companyDomain: z.string().trim().max(200).nullable().optional(),
  nextFollowUpAt: z.coerce.date().nullable().optional(),
});
export type ContactInput = z.infer<typeof ContactInput>;

async function resolveCompanyId(userId: string, input: ContactInput, source: DataSource): Promise<string | null> {
  if (input.companyId) {
    const c = await db.company.findFirst({ where: { id: input.companyId, userId } });
    if (c) return c.id;
  }
  let domain = normalizeDomain(input.companyDomain);
  if (!domain && input.email) {
    const d = emailDomain(input.email);
    if (d && !FREEMAIL.test(d)) domain = d;
  }
  if (domain) {
    const c = await db.company.upsert({
      where: { userId_domain: { userId, domain } },
      create: { userId, domain, name: input.companyName || domain.split(".")[0].replace(/^\w/, (x) => x.toUpperCase()), website: `https://${domain}`, source },
      update: input.companyName ? {} : {},
    });
    return c.id;
  }
  if (input.companyName) {
    const existing = await db.company.findFirst({ where: { userId, name: { equals: input.companyName, mode: "insensitive" } } });
    if (existing) return existing.id;
    return (await db.company.create({ data: { userId, name: input.companyName, source } })).id;
  }
  return null;
}

/** Create or merge a contact (deduplicated by email per user). Never overwrites user-entered values with blanks. */
export async function saveContact(userId: string, input: ContactInput): Promise<{ contact: Contact; created: boolean }> {
  const email = normalizeEmail(input.email) || null;
  const source = input.source ?? "MANUAL";
  const names = splitName(input.fullName);
  const companyId = await resolveCompanyId(userId, input, source);
  const dnc = email ? await isDoNotContact(userId, email) : null;

  const data = {
    fullName: input.fullName,
    firstName: input.firstName ?? names.firstName,
    lastName: input.lastName ?? names.lastName,
    title: input.title ?? undefined,
    department: input.department ?? undefined,
    seniority: input.seniority ?? undefined,
    emailStatus: input.emailStatus ?? undefined,
    confidence: input.confidence ?? undefined,
    linkedinUrl: input.linkedinUrl ?? undefined,
    location: input.location ?? undefined,
    notes: input.notes ?? undefined,
    tags: input.tags ?? undefined,
    nextFollowUpAt: input.nextFollowUpAt ?? undefined,
    companyId: companyId ?? undefined,
  };

  if (email) {
    const existing = await db.contact.findUnique({ where: { userId_email: { userId, email } } });
    if (existing) {
      const merged = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== null && v !== ""));
      const contact = await db.contact.update({
        where: { id: existing.id },
        data: {
          ...merged,
          sourceUrls: [...new Set([...existing.sourceUrls, ...(input.sourceUrls ?? [])])].slice(0, 10),
          status: dnc ? "DO_NOT_CONTACT" : undefined,
        },
      });
      return { contact, created: false };
    }
  }
  const contact = await db.contact.create({
    data: {
      userId,
      email,
      source,
      sourceUrls: input.sourceUrls ?? [],
      status: dnc ? "DO_NOT_CONTACT" : "NEW",
      ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)),
      fullName: input.fullName,
    },
  });
  return { contact, created: true };
}

export function contactWhere(userId: string, url: URL): Prisma.ContactWhereInput {
  const q = url.searchParams.get("q")?.trim();
  const status = url.searchParams.get("status") as ContactStatus | null;
  const emailStatus = url.searchParams.get("emailStatus") as EmailStatus | null;
  const companyId = url.searchParams.get("companyId");
  const tag = url.searchParams.get("tag");
  return {
    userId,
    status: status || undefined,
    emailStatus: emailStatus || undefined,
    companyId: companyId || undefined,
    tags: tag ? { has: tag } : undefined,
    OR: q
      ? [
          { fullName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
          { company: { name: { contains: q, mode: "insensitive" } } },
        ]
      : undefined,
  };
}

