import { z } from "zod";
import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, parseBody } from "@/lib/api";
import { env } from "@/lib/env";
import { discoverCompanies } from "@/lib/ai/research";
import * as hunter from "@/lib/discovery/hunter";

export const maxDuration = 300;

const Body = z.object({
  role: z.string().trim().min(2).max(120),
  industry: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  provider: z.enum(["ai", "hunter"]).default("ai"),
});

export const POST = authed(async ({ req, user }) => {
  await limitUser(user.id, "aiResearch");
  const q = await parseBody(req, Body);
  const saved = new Set((await db.company.findMany({ where: { userId: user.id }, select: { domain: true } })).map((c) => c.domain));

  if (q.provider === "hunter") {
    const key = hunter.hunterKeyFor(user);
    if (!key) throw new HttpError(400, "Add a Hunter.io API key in Settings to use Hunter discovery.");
    const query = [q.industry, "companies", q.location ? `in ${q.location}` : "", `hiring ${q.role}`].filter(Boolean).join(" ");
    const list = await hunter.discoverCompanies(key, query);
    return list.slice(0, 25).map((c) => ({
      name: c.organization || c.domain,
      domain: c.domain,
      industry: q.industry ?? null,
      location: q.location ?? null,
      why: "Matched Hunter Discover query",
      sourceUrl: `https://${c.domain}`,
      source: "HUNTER",
      saved: saved.has(c.domain),
    }));
  }
  if (!env.anthropicConfigured) throw new HttpError(503, "AI discovery needs ANTHROPIC_API_KEY on the server.");
  const profile = await db.candidateProfile.findUnique({ where: { userId: user.id } });
  const list = await discoverCompanies({ ...q, skills: profile?.skills });
  return list.map((c) => ({ ...c, source: "AI_RESEARCH", saved: c.domain ? saved.has(c.domain) : false }));
});
