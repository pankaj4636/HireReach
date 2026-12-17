import { z } from "zod";
import type { CandidateProfile, Company, Contact } from "@prisma/client";
import { structured } from "./client";

export const EMAIL_TYPES = {
  internship_inquiry: "Internship inquiry",
  job_application: "Full-time job inquiry",
  referral_request: "Referral request",
  informational: "Informational / networking",
  follow_up: "Follow-up",
} as const;
export type EmailType = keyof typeof EMAIL_TYPES;

export const TONES = {
  professional: "Professional",
  friendly: "Warm & friendly",
  concise: "Short & direct",
  enthusiastic: "Enthusiastic",
  formal: "Formal",
} as const;
export type Tone = keyof typeof TONES;

const Output = z.object({
  subject: z.string(),
  body: z.string().describe("Plain-text email body including greeting and sign-off. No placeholders in brackets."),
  personalizationNotes: z.array(z.string()).describe("Which provided facts were used to personalise, for the user's review"),
});

export interface GenerateInput {
  profile: Pick<
    CandidateProfile,
    "fullName" | "headline" | "summary" | "skills" | "education" | "experience" | "projects" | "achievements" | "links"
  > | null;
  senderName: string;
  signature?: string | null;
  contact: Pick<Contact, "fullName" | "firstName" | "title" | "department">;
  company: Pick<Company, "name" | "industry" | "description" | "research"> | null;
  targetRole?: string | null;
  emailType: EmailType;
  tone: Tone;
  customInstructions?: string | null;
  previousEmails?: { subject: string; body: string; sentAt?: Date | null }[];
  followUpNumber?: number;
  attachResume?: boolean;
}

const SYSTEM = `You write cold outreach emails for students and job seekers contacting recruiters and hiring managers.

Hard rules (never break these):
1. Use ONLY facts present in <candidate>, <recipient> and <company>. Never invent achievements, metrics, employers, projects, mutual connections, prior conversations, or details about the recipient or company.
2. If a fact you would like to use is missing, write around it. Never output bracketed placeholders like [Your Name].
3. Do not claim the candidate has applied, been referred, or spoken to anyone unless stated.
4. Keep it skimmable: 90-160 words for a first email, 40-90 words for a follow-up. No more than one clear ask.
5. Address the recipient by first name if known. Tailor the angle to their role (recruiter vs engineering manager vs founder).
6. If a resume is attached, mention it once.
7. End with the candidate's name (and signature block if provided). Do not add unsubscribe boilerplate.
8. Subject lines: specific, under 60 characters, no clickbait, no ALL CAPS.`;

export async function generateEmail(input: GenerateInput) {
  const isFollowUp = input.emailType === "follow_up" || (input.followUpNumber ?? 0) > 0;
  const research = input.company?.research as { summary?: string; talkingPoints?: string[] } | null | undefined;

  const prompt = `<candidate>
name: ${input.profile?.fullName || input.senderName}
headline: ${input.profile?.headline ?? ""}
summary: ${input.profile?.summary ?? ""}
skills: ${(input.profile?.skills ?? []).join(", ")}
education: ${JSON.stringify(input.profile?.education ?? [])}
experience: ${JSON.stringify(input.profile?.experience ?? [])}
projects: ${JSON.stringify(input.profile?.projects ?? [])}
achievements: ${JSON.stringify(input.profile?.achievements ?? [])}
links: ${JSON.stringify(input.profile?.links ?? [])}
</candidate>

<recipient>
name: ${input.contact.fullName}
first_name: ${input.contact.firstName ?? ""}
title: ${input.contact.title ?? "unknown"}
department: ${input.contact.department ?? ""}
</recipient>

<company>
name: ${input.company?.name ?? "unknown"}
industry: ${input.company?.industry ?? ""}
description: ${input.company?.description ?? ""}
research_summary: ${research?.summary ?? ""}
talking_points: ${JSON.stringify(research?.talkingPoints ?? [])}
</company>

<request>
email_type: ${isFollowUp ? `follow-up #${input.followUpNumber ?? 1}` : input.emailType}
target_role: ${input.targetRole ?? "not specified"}
tone: ${input.tone}
resume_attached: ${input.attachResume ? "yes" : "no"}
signature_block: ${input.signature ?? ""}
extra_instructions_from_candidate: ${input.customInstructions ?? ""}
</request>
${
  input.previousEmails?.length
    ? `<previous_emails_in_thread>\n${input.previousEmails
        .map((e, i) => `#${i + 1} subject: ${e.subject}\n${e.body}`)
        .join("\n---\n")}\n</previous_emails_in_thread>\nWrite a polite, brief follow-up that adds one new angle without repeating the first email. Reuse the original subject prefixed with "Re: " unless it already starts with it.`
    : ""
}
Write the email.`;

  const out = await structured({ system: SYSTEM, prompt, schema: Output, effort: "medium", maxTokens: 8000 });
  const sourceText = prompt;
  return { ...out, groundingWarnings: groundingCheck(out.subject + "\n" + out.body, sourceText) };
}

/**
 * Cheap post-generation guardrail: flag numbers, percentages, URLs, emails and bracket
 * placeholders that do not appear anywhere in the inputs the model was given.
 */
export function groundingCheck(output: string, source: string): string[] {
  const warnings: string[] = [];
  const src = source.toLowerCase();
  const placeholders = output.match(/\[[^\]]{2,40}\]/g);
  if (placeholders) warnings.push(`Contains placeholder text: ${placeholders.join(", ")}`);
  for (const url of output.match(/https?:\/\/[^\s)]+/g) ?? []) {
    if (!src.includes(url.toLowerCase().replace(/[.,]$/, ""))) warnings.push(`Link not found in your profile: ${url}`);
  }
  for (const email of output.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []) {
    if (!src.includes(email.toLowerCase())) warnings.push(`Email address not in your inputs: ${email}`);
  }
  for (const num of output.match(/\b\d+(?:[.,]\d+)?\s?(?:%|\+|k|x|users|students|customers)?/gi) ?? []) {
    const n = num.trim().replace(/\s/g, "").toLowerCase();
    const bare = n.replace(/[%+kx]|users|students|customers/g, "");
    if (bare.length >= 2 && !src.includes(bare) && !/^(19|20)\d\d$/.test(bare)) {
      warnings.push(`Figure "${num.trim()}" is not in your profile. Please double-check it.`);
    }
  }
  return [...new Set(warnings)];
}
