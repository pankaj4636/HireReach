import { db } from "./db";
import type { ProfileData } from "@/app/(app)/resume/resume-client";

export async function loadProfile(userId: string, fallbackName: string | null): Promise<ProfileData> {
  const p = await db.candidateProfile.findUnique({ where: { userId } });
  return {
    fullName: p?.fullName ?? fallbackName,
    headline: p?.headline ?? null,
    summary: p?.summary ?? null,
    location: p?.location ?? null,
    skills: p?.skills ?? [],
    achievements: p?.achievements ?? [],
    targetRoles: p?.targetRoles ?? [],
    preferredLocations: p?.preferredLocations ?? [],
    industries: p?.industries ?? [],
    jobTypes: p?.jobTypes ?? [],
    links: (p?.links as ProfileData["links"]) ?? [],
    education: (p?.education as ProfileData["education"]) ?? [],
    experience: (p?.experience as ProfileData["experience"]) ?? [],
    projects: (p?.projects as ProfileData["projects"]) ?? [],
  };
}

