import { z } from "zod";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, parseBody } from "@/lib/api";
import { normalizeDomain } from "@/lib/utils";
import * as hunter from "@/lib/discovery/hunter";

const Body = z.object({ domain: z.string(), firstName: z.string().min(1), lastName: z.string().min(1) });

/** Look up a specific person's published business email via Hunter's Email Finder (with sources + score). */
export const POST = authed(async ({ req, user }) => {
  await limitUser(user.id, "discovery");
  const b = await parseBody(req, Body);
  const key = hunter.hunterKeyFor(user);
  if (!key) throw new HttpError(400, "Add a Hunter.io API key in Settings to look up emails.");
  const domain = normalizeDomain(b.domain);
  if (!domain) throw new HttpError(400, "Invalid domain");
  const r = await hunter.emailFinder(key, domain, b.firstName, b.lastName);
  if (!r.email) return { email: null, message: "No published email found for this person." };
  return {
    email: r.email.toLowerCase(),
    confidence: r.score,
    emailStatus: hunter.mapHunterStatus(r.verification?.status),
    sourceUrls: r.sources.map((s) => s.uri).slice(0, 5),
    position: r.position,
    linkedinUrl: r.linkedin_url,
  };
});
