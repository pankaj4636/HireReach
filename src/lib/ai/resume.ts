import { z } from "zod";
import { structured } from "./client";

export const ParsedResume = z.object({
  fullName: z.string().nullable(),
  headline: z.string().nullable().describe("One-line professional headline, derived only from the resume"),
  summary: z.string().nullable(),
  location: z.string().nullable(),
  phone: z.string().nullable(),
  links: z.array(z.object({ label: z.string(), url: z.string() })),
  skills: z.array(z.string()),
  education: z.array(
    z.object({
      school: z.string(),
      degree: z.string().nullable(),
      field: z.string().nullable(),
      start: z.string().nullable(),
      end: z.string().nullable(),
      grade: z.string().nullable(),
    }),
  ),
  experience: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      start: z.string().nullable(),
      end: z.string().nullable(),
      highlights: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      tech: z.array(z.string()),
      url: z.string().nullable(),
    }),
  ),
  achievements: z.array(z.string()),
  suggestedRoles: z.array(z.string()).describe("Roles this candidate is a fit for, e.g. 'Software Engineer Intern'"),
});
export type ParsedResume = z.infer<typeof ParsedResume>;

const SYSTEM = `You extract structured candidate profiles from resumes.
Rules:
- Copy facts exactly as written. Never invent, embellish, round up, or infer metrics, employers, dates, grades or links.
- If a field is absent, use null or an empty list.
- Keep highlights close to the original wording; you may shorten them.
- Skills: list concrete technologies, languages, tools and domain skills that literally appear in the resume.`;

export async function parseResumeWithAI(text: string, pdfBase64?: string): Promise<ParsedResume> {
  return structured({
    system: SYSTEM,
    prompt: pdfBase64
      ? "Extract the candidate profile from the attached resume."
      : `Extract the candidate profile from this resume text:\n\n<resume>\n${text}\n</resume>`,
    schema: ParsedResume,
    effort: "low",
    documents: pdfBase64 ? [{ base64: pdfBase64, mediaType: "application/pdf" }] : undefined,
  });
}
