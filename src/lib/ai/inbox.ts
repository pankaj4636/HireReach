import { z } from "zod";
import type { ReplyCategory } from "@prisma/client";
import { structured } from "./client";

const Classification = z.object({
  category: z.enum([
    "INTERESTED",
    "INTERVIEW",
    "REFERRAL",
    "NEEDS_INFO",
    "REJECTED",
    "OUT_OF_OFFICE",
    "UNSUBSCRIBE",
    "BOUNCE",
    "OTHER",
  ]),
  reason: z.string().describe("One sentence explaining the classification"),
});

const SYSTEM = `You classify a recruiter's reply to a job seeker's cold email.
Categories:
- INTERESTED: positive, wants to continue, asks to share availability or more details about fit
- INTERVIEW: explicitly offers or schedules an interview/call/assessment
- REFERRAL: offers to refer, forwards to another person, or points to a colleague
- NEEDS_INFO: asks for resume, portfolio, transcripts, visa status, or clarification
- REJECTED: declines, no openings, not a fit
- OUT_OF_OFFICE: automatic away message
- UNSUBSCRIBE: asks not to be contacted again
- BOUNCE: delivery failure notice
- OTHER: anything else`;

/** Fast rule-based pre-check so bounces/OOO/opt-outs work even without AI configured. */
export function heuristicClassify(from: string, subject: string, body: string): { category: ReplyCategory; reason: string } | null {
  const f = from.toLowerCase();
  const t = `${subject}\n${body}`.toLowerCase();
  if (f.includes("mailer-daemon") || f.includes("postmaster") || /delivery status notification|undeliverable|address not found/.test(t))
    return { category: "BOUNCE", reason: "Delivery failure notice" };
  if (/out of (the )?office|on leave|automatic reply|auto-reply|autoreply/.test(t))
    return { category: "OUT_OF_OFFICE", reason: "Automatic away reply" };
  if (/\b(unsubscribe|remove me|stop emailing|do not contact|don't contact|no thanks)\b/.test(t))
    return { category: "UNSUBSCRIBE", reason: "Asked not to be contacted" };
  return null;
}

export async function classifyReply(from: string, subject: string, body: string, aiAvailable: boolean) {
  const h = heuristicClassify(from, subject, body);
  if (h) return h;
  if (!aiAvailable) return { category: "OTHER" as ReplyCategory, reason: "Not classified (AI not configured)" };
  return structured({
    system: SYSTEM,
    prompt: `From: ${from}\nSubject: ${subject}\n\n${body.slice(0, 6000)}`,
    schema: Classification,
    effort: "low",
    maxTokens: 2000,
  });
}

const Suggestion = z.object({ body: z.string() });

export async function suggestReply(opts: {
  candidateName: string;
  profileSummary: string;
  thread: { direction: string; from: string; body: string }[];
  instruction?: string;
}) {
  return structured({
    system: `You draft replies for a job seeker responding to a recruiter.
Never invent facts about the candidate (availability, grades, visa status, salary expectations). Where the recruiter asks for something unknown, leave a clearly marked TODO line like "TODO: add your availability" so the candidate fills it in before sending.
Be concise, warm and professional. Plain text, sign off with the candidate's name.`,
    prompt: `Candidate: ${opts.candidateName}\nProfile: ${opts.profileSummary}\n\nThread (oldest first):\n${opts.thread
      .map((m) => `[${m.direction}] ${m.from}:\n${m.body.slice(0, 3000)}`)
      .join("\n---\n")}\n\n${opts.instruction ? `Candidate's instruction: ${opts.instruction}\n` : ""}Draft the reply body.`,
    schema: Suggestion,
    effort: "low",
    maxTokens: 4000,
  });
}
