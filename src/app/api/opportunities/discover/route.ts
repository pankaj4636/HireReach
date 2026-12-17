import { z } from "zod";
import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, parseBody } from "@/lib/api";
import { env } from "@/lib/env";
import { discoverOpportunities } from "@/lib/ai/research";
import { matchScore } from "@/lib/matching";

export const maxDuration = 300;

const Body = z.object({ role: z.string().trim().min(2), location: z.string().optional(), company: z.string().optional() });

export const POST = authed(async ({ req, user }) => {
  await limitUser(user.id, "aiResearch");
  const q = await parseBody(req, Body);
  if (!env.anthropicConfigured) throw new HttpError(503, "Opportunity discovery needs ANTHROPIC_API_KEY on the server.");
  const profile = await db.candidateProfile.findUnique({ where: { userId: user.id } });
  const found = await discoverOpportunities(q);
  const saved = new Set((await db.opportunity.findMany({ where: { userId: user.id }, select: { url: true } })).map((o) => o.url));
  return found.map((o) => {
    const m = matchScore(profile?.skills ?? [], `${o.title} ${o.description ?? ""}`);
    return { ...o, matchScore: m.score, matchedSkills: m.matched, saved: saved.has(o.url) };
  });
});
