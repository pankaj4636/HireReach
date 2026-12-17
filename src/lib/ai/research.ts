import { z } from "zod";
import { extractJson, isGrounded, webResearch, type WebSource } from "./client";

const GROUNDING = `Only report what you found in search results or fetched pages during this session.
Never guess or construct email addresses. Never invent people, roles, URLs, or job postings.
If you could not verify something, leave it out.`;

/* ---------------- Company research ---------------- */

const CompanyResearch = z.object({
  summary: z.string(),
  website: z.string().nullable(),
  careersUrl: z.string().nullable(),
  industry: z.string().nullable(),
  size: z.string().nullable(),
  headquarters: z.string().nullable(),
  products: z.array(z.string()),
  techStack: z.array(z.string()),
  recentNews: z.array(z.object({ title: z.string(), url: z.string() })),
  hiringSignals: z.array(z.string()),
  talkingPoints: z.array(z.string()).describe("Specific, verifiable hooks a candidate could reference in a cold email"),
  hiringDepartments: z.array(z.string()),
});
export type CompanyResearch = z.infer<typeof CompanyResearch> & { sources: WebSource[] };

export async function researchCompany(name: string, domain?: string | null, targetRole?: string | null): Promise<CompanyResearch> {
  const { text, sources } = await webResearch({
    system: `You are a company research analyst helping a student prepare job outreach. ${GROUNDING}`,
    prompt: `Research the company "${name}"${domain ? ` (website domain: ${domain})` : ""}${
      targetRole ? ` for a candidate targeting "${targetRole}" roles` : ""
    }.
Find: what they do, products, size, HQ, engineering/tech stack signals, recent news (last 12 months), hiring signals, official careers page, and departments that hire for the role.
Finish your answer with a single \`\`\`json block matching:
{"summary":string,"website":string|null,"careersUrl":string|null,"industry":string|null,"size":string|null,"headquarters":string|null,"products":string[],"techStack":string[],"recentNews":[{"title":string,"url":string}],"hiringSignals":string[],"talkingPoints":string[],"hiringDepartments":string[]}`,
    maxSearches: 6,
  });
  const parsed = CompanyResearch.parse(extractJson(text));
  return {
    ...parsed,
    careersUrl: parsed.careersUrl && isGrounded(parsed.careersUrl, sources) ? parsed.careersUrl : parsed.careersUrl && domain && parsed.careersUrl.includes(domain) ? parsed.careersUrl : null,
    recentNews: parsed.recentNews.filter((n) => isGrounded(n.url, sources)),
    sources,
  };
}

/* ---------------- Company discovery ---------------- */

const DiscoveredCompanies = z.object({
  companies: z.array(
    z.object({
      name: z.string(),
      domain: z.string().nullable(),
      industry: z.string().nullable(),
      location: z.string().nullable(),
      why: z.string().describe("Why this company fits the search"),
      sourceUrl: z.string(),
    }),
  ),
});

export async function discoverCompanies(q: { role: string; industry?: string; location?: string; skills?: string[]; count?: number }) {
  const { text, sources } = await webResearch({
    system: `You help students find companies that hire for a role. ${GROUNDING}`,
    prompt: `Find up to ${q.count ?? 12} real companies that are currently hiring or regularly hire for "${q.role}"${
      q.industry ? ` in the ${q.industry} industry` : ""
    }${q.location ? ` in or near ${q.location}` : ""}.${q.skills?.length ? ` Candidate skills: ${q.skills.slice(0, 15).join(", ")}.` : ""}
Prefer companies with evidence of openings (careers pages, job boards, news). Each company must have a sourceUrl from your search results.
Finish with a single \`\`\`json block: {"companies":[{"name":string,"domain":string|null,"industry":string|null,"location":string|null,"why":string,"sourceUrl":string}]}`,
    maxSearches: 8,
  });
  const parsed = DiscoveredCompanies.parse(extractJson(text));
  return parsed.companies.filter((c) => isGrounded(c.sourceUrl, sources));
}

/* ---------------- Opportunity discovery ---------------- */

const Opportunities = z.object({
  opportunities: z.array(
    z.object({
      title: z.string(),
      companyName: z.string(),
      url: z.string(),
      location: z.string().nullable(),
      type: z.string().nullable(),
      description: z.string().nullable(),
    }),
  ),
});

export async function discoverOpportunities(q: { role: string; location?: string; company?: string; count?: number }) {
  const { text, sources } = await webResearch({
    system: `You find live job and internship postings. ${GROUNDING} Only include postings whose URL you actually saw.`,
    prompt: `Find up to ${q.count ?? 10} current postings for "${q.role}"${q.company ? ` at ${q.company}` : ""}${
      q.location ? ` in ${q.location}` : ""
    }. Prefer official careers pages and reputable job boards. Skip postings that look expired.
Finish with a single \`\`\`json block: {"opportunities":[{"title":string,"companyName":string,"url":string,"location":string|null,"type":string|null,"description":string|null}]}`,
    maxSearches: 8,
  });
  const parsed = Opportunities.parse(extractJson(text));
  return parsed.opportunities.filter((o) => isGrounded(o.url, sources));
}

/* ---------------- Public people discovery (names + titles only) ---------------- */

const People = z.object({
  people: z.array(
    z.object({
      fullName: z.string(),
      title: z.string(),
      sourceUrl: z.string(),
    }),
  ),
});

/**
 * Finds publicly listed recruiting / hiring staff (names and titles only) from public pages.
 * Emails are deliberately NOT produced here: they must come from a verification provider,
 * the company's own website, a CSV import, or the user.
 */
export async function discoverPeople(company: string, domain: string | null, role?: string) {
  const { text, sources } = await webResearch({
    system: `You find publicly listed recruiting and hiring staff at a company, using public pages such as the company website, press, conference talks and public professional profile pages that search engines index. ${GROUNDING} Never output email addresses or phone numbers.`,
    prompt: `Find people at ${company}${domain ? ` (${domain})` : ""} who work in recruiting, talent acquisition, university/campus hiring, HR, or who manage hiring for ${role ?? "engineering"} roles.
Only include current employees where a source states their role. Finish with a single \`\`\`json block: {"people":[{"fullName":string,"title":string,"sourceUrl":string}]}`,
    maxSearches: 6,
  });
  const parsed = People.parse(extractJson(text));
  return parsed.people.filter((p) => isGrounded(p.sourceUrl, sources));
}
