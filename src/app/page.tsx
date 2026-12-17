import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, CheckCircle2, FileText, Inbox, Mail, Search, ShieldCheck, Sparkles, Timer } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { Logo, ThemeToggle } from "@/components/shell";

const FEATURES = [
  { icon: FileText, title: "Resume intelligence", body: "Upload a PDF or DOCX. HireReach extracts your skills, projects and experience into a reusable profile." },
  { icon: Search, title: "Recruiter discovery", body: "Find recruiters and hiring managers with published business emails, each with its source and verification status." },
  { icon: Building2, title: "Company research", body: "An AI research agent reads the web for you: products, news, tech stack and the careers page, with citations." },
  { icon: Sparkles, title: "Grounded AI emails", body: "Personalised cold emails that only use facts from your resume and real research. Nothing is made up." },
  { icon: Timer, title: "Smart follow-ups", body: "Follow-ups are scheduled in business hours and stop the moment a recruiter replies." },
  { icon: Inbox, title: "Unified inbox", body: "Every recruiter conversation in one place, auto-sorted into interested, interview, referral and more." },
];

const STEPS = ["Upload your resume", "Pick a target role", "Discover companies & recruiters", "Review AI-written emails", "Send from your Gmail", "Track replies & follow-ups"];

export default async function Landing() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login" className="rounded-lg px-4 py-2 text-sm font-medium text-muted hover:text-fg">
            Sign in
          </Link>
          <Link href="/signup" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-500">
            Get started
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 -top-40 h-[500px] bg-[radial-gradient(ellipse_at_top,rgba(59,99,246,0.18),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-6 pb-16 pt-20 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-xs text-muted">
            <Sparkles className="h-3.5 w-3.5 text-brand-500" /> Your AI career outreach assistant
          </span>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-6xl">
            Reach the right recruiters,{" "}
            <span className="bg-gradient-to-r from-brand-500 to-violet-500 bg-clip-text text-transparent">without the busywork.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted">
            HireReach finds recruiters and hiring managers, researches each company, writes honest personalised emails from your resume, sends them
            from your Gmail after you approve, and follows up for you.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3 font-medium text-white shadow-lg shadow-brand-600/25 hover:bg-brand-500">
              Start for free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/login" className="rounded-xl border border-line bg-panel px-6 py-3 font-medium hover:bg-panel-2">
              I have an account
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-line bg-panel p-6">
              <f.icon className="h-5 w-5 text-brand-500" />
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-panel">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">From resume to reply in one workflow</h2>
            <ol className="mt-6 space-y-3">
              {STEPS.map((s, i) => (
                <li key={s} className="flex items-center gap-3 text-sm">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-500/10 text-xs font-semibold text-brand-600">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-2xl border border-line bg-bg p-6">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Built to be trustworthy
            </div>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              {[
                "Every contact shows where it came from and how it was verified.",
                "Emails are never guessed or fabricated.",
                "Nothing is sent until you review and approve it.",
                "Daily send limits, business-hour scheduling and duplicate protection.",
                "Do-not-contact list, and automatic opt-out when someone asks.",
                "OAuth tokens encrypted at rest. Disconnect any time.",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-emerald-500" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl items-center justify-between px-6 py-8 text-xs text-muted">
        <span>© {new Date().getFullYear()} HireReach</span>
        <span className="flex items-center gap-1">
          <Mail className="h-3.5 w-3.5" /> Sends only through your own Gmail account
        </span>
      </footer>
    </div>
  );
}
