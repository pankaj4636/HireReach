import { z } from "zod";
import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, parseBody } from "@/lib/api";
import { normalizeDomain } from "@/lib/utils";
import * as hunter from "@/lib/discovery/hunter";
import { crawlCompanySite, hasMx } from "@/lib/discovery/website";

export const maxDuration = 120;

const Body = z.object({
  domain: z.string().min(3),
  department: z.string().optional(),
  onlyRecruiting: z.boolean().default(true),
  includeWebsite: z.boolean().default(true),
});

export interface DiscoveredContact {
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  department: string | null;
  seniority: string | null;
  email: string;
  emailStatus: string;
  confidence: number | null;
  linkedinUrl: string | null;
  source: "HUNTER" | "WEBSITE";
  sourceUrls: string[];
  isGeneric: boolean;
  saved: boolean;
}

/**
 * Find publicly-sourced business emails at a company domain.
 * Results come from (a) Hunter.io's index with original source URLs and (b) the company's own
 * public pages. Nothing is guessed: every row carries the place it was found.
 */
export const POST = authed(async ({ req, user }) => {
  await limitUser(user.id, "discovery");
  const body = await parseBody(req, Body);
  const domain = normalizeDomain(body.domain);
  if (!domain) throw new HttpError(400, "Enter a valid company domain, like acme.com");

  const results = new Map<string, DiscoveredContact>();
  const organization: {
    name: string | null;
    industry: string | null;
    description: string | null;
    headcount: string | null;
    location: string | null;
    linkedin: string | null;
    careersUrl: string | null;
  } = { name: null, industry: null, description: null, headcount: null, location: null, linkedin: null, careersUrl: null };
  const notes: string[] = [];

  const key = hunter.hunterKeyFor(user);
  if (key) {
    const res = await hunter.domainSearch(key, domain, { department: body.department, limit: 50 });
    Object.assign(organization, {
      name: res.organization,
      industry: res.industry,
      description: res.description,
      headcount: res.headcount,
      location: [res.city, res.country].filter(Boolean).join(", ") || null,
      linkedin: res.linkedin,
    });
    for (const e of res.emails) {
      const fullName = [e.first_name, e.last_name].filter(Boolean).join(" ") || e.value;
      if (body.onlyRecruiting && e.type === "personal" && !hunter.RECRUITING_TITLE_RE.test(`${e.position ?? ""} ${e.department ?? ""}`)) continue;
      results.set(e.value.toLowerCase(), {
        fullName,
        firstName: e.first_name,
        lastName: e.last_name,
        title: e.position,
        department: e.department,
        seniority: e.seniority,
        email: e.value.toLowerCase(),
        emailStatus: hunter.mapHunterStatus(e.verification?.status),
        confidence: e.confidence,
        linkedinUrl: e.linkedin,
        source: "HUNTER",
        sourceUrls: e.sources.map((s) => s.uri).slice(0, 5),
        isGeneric: e.type === "generic",
        saved: false,
      });
    }
  } else {
    notes.push("Hunter.io is not configured, so only the company's own website was searched. Add a key in Settings for broader coverage.");
  }

  if (body.includeWebsite) {
    const site = await crawlCompanySite(domain);
    const mx = await hasMx(domain);
    for (const e of site.emails) {
      if (results.has(e.email)) {
        results.get(e.email)!.sourceUrls.push(e.sourceUrl);
        continue;
      }
      results.set(e.email, {
        fullName: e.isGeneric ? `${e.email.split("@")[0]} (${domain})` : e.email.split("@")[0],
        firstName: null,
        lastName: null,
        title: e.isGeneric ? "Team inbox" : null,
        department: /careers|jobs|hr|recruit|talent|hiring/.test(e.email) ? "hr" : null,
        seniority: null,
        email: e.email,
        emailStatus: "UNVERIFIED",
        confidence: null,
        linkedinUrl: null,
        source: "WEBSITE",
        sourceUrls: [e.sourceUrl],
        isGeneric: e.isGeneric,
        saved: false,
      });
    }
    if (!mx) notes.push(`${domain} has no MX records, so it may not receive email.`);
    if (!site.pagesChecked.length) notes.push("The company website could not be read (blocked by robots.txt or unreachable).");
    organization.careersUrl = site.careersUrl;
  }

  const savedEmails = new Set(
    (await db.contact.findMany({ where: { userId: user.id, email: { in: [...results.keys()] } }, select: { email: true } })).map((c) => c.email),
  );
  const contacts = [...results.values()].map((c) => ({ ...c, saved: savedEmails.has(c.email) }));
  contacts.sort((a, b) => Number(a.isGeneric) - Number(b.isGeneric) || (b.confidence ?? 0) - (a.confidence ?? 0));
  return { domain, organization, contacts, notes };
});
