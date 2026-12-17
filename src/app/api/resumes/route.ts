import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { authed, HttpError } from "@/lib/api";
import { env } from "@/lib/env";
import { extractResumeText, heuristicName, heuristicSkills, MAX_RESUME_BYTES, RESUME_TYPES } from "@/lib/files";
import { parseResumeWithAI } from "@/lib/ai/resume";
import { logActivity } from "@/lib/activity";
import { putResumeFile } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 120;

export const GET = authed(async ({ user }) =>
  db.resume.findMany({
    where: { userId: user.id },
    select: { id: true, fileName: true, mimeType: true, size: true, isPrimary: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  }),
);

export const POST = authed(async ({ req, user }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file uploaded");
  if (!RESUME_TYPES[file.type]) throw new HttpError(400, "Upload a PDF or DOCX file");
  if (file.size > MAX_RESUME_BYTES) throw new HttpError(400, "Resume must be under 5 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const text = await extractResumeText(buf, file.type);
  if (text.length < 50 && file.type !== "application/pdf") throw new HttpError(400, "Couldn't read text from this file");

  const hasPrimary = (await db.resume.count({ where: { userId: user.id, isPrimary: true } })) > 0;
  const stored = await putResumeFile(user.id, buf, file.type);
  const resume = await db.resume.create({
    data: { userId: user.id, fileName: file.name.replace(/[^\w.\- ]/g, "_"), mimeType: file.type, size: file.size, ...stored, text, isPrimary: !hasPrimary },
  });

  // Build / refresh the candidate profile
  let parsed;
  let usedAI = false;
  if (env.anthropicConfigured) {
    parsed = await parseResumeWithAI(text, file.type === "application/pdf" ? buf.toString("base64") : undefined);
    usedAI = true;
  }
  const existing = await db.candidateProfile.findUnique({ where: { userId: user.id } });
  const data: Prisma.CandidateProfileUncheckedCreateInput = parsed
    ? {
        userId: user.id,
        fullName: parsed.fullName ?? user.name,
        headline: parsed.headline,
        summary: parsed.summary,
        location: parsed.location,
        phone: parsed.phone,
        links: parsed.links,
        skills: parsed.skills,
        education: parsed.education,
        experience: parsed.experience,
        projects: parsed.projects,
        achievements: parsed.achievements,
        targetRoles: existing?.targetRoles.length ? existing.targetRoles : parsed.suggestedRoles.slice(0, 5),
      }
    : {
        userId: user.id,
        fullName: existing?.fullName ?? heuristicName(text) ?? user.name,
        skills: [...new Set([...(existing?.skills ?? []), ...heuristicSkills(text)])],
      };
  const { userId: _u, ...update } = data;
  void _u;
  await db.candidateProfile.upsert({ where: { userId: user.id }, create: data, update });
  await logActivity(user.id, "resume.uploaded", `Uploaded resume ${resume.fileName}`);
  return { id: resume.id, usedAI };
});
