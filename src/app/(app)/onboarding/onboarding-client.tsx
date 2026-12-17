"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Mail, Plug } from "lucide-react";
import { Button, Card, Badge } from "@/components/ui";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { PreferencesForm, ResumeUploader, type ProfileData } from "../resume/resume-client";

export function OnboardingClient({ hasResume, gmailConnected, googleConfigured, profile, name }: { hasResume: boolean; gmailConnected: boolean; googleConfigured: boolean; profile: ProfileData; name: string }) {
  const router = useRouter();
  const [step, setStep] = useState(hasResume ? (profile.targetRoles.length ? 2 : 1) : 0);
  const steps = ["Upload your resume", "Set your goals", "Connect Gmail"];
  const finish = async () => {
    await api("/api/settings", { method: "PATCH", body: { onboarded: true } });
    router.push("/discover");
  };
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Welcome{name ? `, ${name.split(" ")[0]}` : ""}! Let&apos;s set up your outreach.</h1>
      <p className="mt-1 text-sm text-muted">Three quick steps. You can change everything later.</p>
      <ol className="my-6 flex gap-2">
        {steps.map((s, i) => (
          <li key={s} className={cn("flex flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-xs", i === step ? "border-brand-500 bg-brand-500/5" : "border-line", i < step && "text-muted")}>
            {i < step ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <span className="grid h-5 w-5 place-items-center rounded-full bg-panel-2 text-[10px] font-semibold">{i + 1}</span>}
            {s}
          </li>
        ))}
      </ol>
      <Card className="p-6">
        {step === 0 && (
          <>
            <h2 className="font-semibold">Upload your resume</h2>
            <p className="mb-4 mt-1 text-sm text-muted">We&apos;ll extract your skills, projects and experience. The AI only ever writes about what&apos;s in your profile.</p>
            <ResumeUploader />
            <div className="mt-4 flex justify-between">
              <Button variant="ghost" onClick={() => setStep(1)}>Skip for now</Button>
              {hasResume && <Button onClick={() => setStep(1)}>Continue</Button>}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h2 className="font-semibold">What are you looking for?</h2>
            {profile.skills.length > 0 && (
              <div className="mb-4 mt-3">
                <p className="mb-2 text-xs text-muted">Skills we found on your resume</p>
                <div className="flex flex-wrap gap-1.5">{profile.skills.slice(0, 24).map((s) => <Badge key={s} tone="blue">{s}</Badge>)}</div>
              </div>
            )}
            <div className="mt-4"><PreferencesForm profile={profile} onSaved={() => setStep(2)} /></div>
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="font-semibold">Connect Gmail</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Emails are sent from your own address after you approve them, and replies are tracked automatically.</p>
            {gmailConnected ? (
              <p className="flex items-center gap-2 text-sm text-emerald-600"><Mail className="h-4 w-4" /> Gmail is connected.</p>
            ) : (
              <a href="/api/gmail/connect"><Button disabled={!googleConfigured}><Plug className="h-4 w-4" /> Connect Gmail</Button></a>
            )}
            <div className="mt-6 flex justify-between">
              <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
              <Button onClick={finish}>{gmailConnected ? "Start discovering" : "Skip and explore"}</Button>
            </div>
          </>
        )}
      </Card>
      <p className="mt-4 text-center text-xs text-muted"><Link href="/dashboard" className="hover:underline">Go to dashboard</Link></p>
    </div>
  );
}
