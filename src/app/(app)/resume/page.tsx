import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { PreferencesForm, ProfileEditor, ResumeList, ResumeUploader } from "./resume-client";
import { loadProfile } from "@/lib/profile";

export const metadata = { title: "Resume & profile" };

export default async function ResumePage() {
  const user = await requireUser();
  const [resumes, profile] = await Promise.all([
    db.resume.findMany({ where: { userId: user.id }, select: { id: true, fileName: true, size: true, isPrimary: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
    loadProfile(user.id, user.name),
  ]);
  return (
    <>
      <PageHeader title="Resume & profile" description="Your resume powers company matching and every email HireReach writes." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Resumes" description="The primary resume is attached to outreach emails." />
            <div className="p-4">
              <ResumeUploader compact />
            </div>
            <ResumeList resumes={resumes.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))} />
          </Card>
          <Card>
            <CardHeader title="Career preferences" />
            <div className="p-5">
              <PreferencesForm profile={profile} />
            </div>
          </Card>
        </div>
        <div className="lg:col-span-2">
          <ProfileEditor key={JSON.stringify(profile)} profile={profile} />
        </div>
      </div>
    </>
  );
}
