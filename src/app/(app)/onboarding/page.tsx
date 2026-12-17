import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { loadProfile } from "@/lib/profile";
import { OnboardingClient } from "./onboarding-client";

export const metadata = { title: "Welcome" };

export default async function Onboarding() {
  const user = await requireUser();
  const [resumes, gmail, profile] = await Promise.all([
    db.resume.count({ where: { userId: user.id } }),
    db.gmailAccount.findUnique({ where: { userId: user.id } }),
    loadProfile(user.id, user.name),
  ]);
  return <OnboardingClient hasResume={resumes > 0} gmailConnected={gmail?.status === "connected"} googleConfigured={env.googleConfigured} profile={profile} name={user.name ?? ""} />;
}
