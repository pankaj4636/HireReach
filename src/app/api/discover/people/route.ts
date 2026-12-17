import { z } from "zod";
import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, parseBody } from "@/lib/api";
import { env } from "@/lib/env";
import { discoverPeople } from "@/lib/ai/research";

export const maxDuration = 300;

const Body = z.object({ companyId: z.string(), role: z.string().optional() });

/** AI web research for publicly listed recruiting staff: names, titles and source pages only. */
export const POST = authed(async ({ req, user }) => {
  await limitUser(user.id, "aiResearch");
  const { companyId, role } = await parseBody(req, Body);
  if (!env.anthropicConfigured) throw new HttpError(503, "AI research needs ANTHROPIC_API_KEY on the server.");
  const company = await db.company.findFirst({ where: { id: companyId, userId: user.id } });
  if (!company) throw new HttpError(404, "Company not found");
  const people = await discoverPeople(company.name, company.domain, role);
  const existing = new Set(
    (await db.contact.findMany({ where: { userId: user.id, companyId }, select: { fullName: true } })).map((c) => c.fullName.toLowerCase()),
  );
  return people.map((p) => ({ ...p, saved: existing.has(p.fullName.toLowerCase()) }));
});
