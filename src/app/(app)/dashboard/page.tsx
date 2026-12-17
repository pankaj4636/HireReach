import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { CheckCircle2, Circle, Clock, Mail, MailCheck, MessageSquareReply, Sparkles, Star, Users, ShieldCheck, CalendarCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getStats } from "@/lib/analytics";
import { Card, CardHeader, PageHeader, Stat, EmptyState } from "@/components/ui";
import { CampaignStatusBadge } from "@/components/status";
import { ActivityChart, CategoryChart } from "./charts";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requireUser();
  const [stats, profile, gmail, resumeCount, activity] = await Promise.all([
    getStats(user.id),
    db.candidateProfile.findUnique({ where: { userId: user.id } }),
    db.gmailAccount.findUnique({ where: { userId: user.id } }),
    db.resume.count({ where: { userId: user.id } }),
    db.activity.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  const t = stats.totals;

  const steps = [
    { done: resumeCount > 0, label: "Upload your resume", href: "/resume" },
    { done: Boolean(profile?.targetRoles.length), label: "Choose target roles", href: "/resume#preferences" },
    { done: gmail?.status === "connected", label: "Connect Gmail", href: "/settings#gmail" },
    { done: t.contacts > 0, label: "Discover or import recruiters", href: "/discover" },
    { done: stats.campaigns.length > 0, label: "Create your first campaign", href: "/campaigns" },
  ];
  const progress = steps.filter((s) => s.done).length;

  return (
    <>
      <PageHeader title={`Hi ${user.name?.split(" ")[0] ?? "there"} 👋`} description="Here's how your outreach is going." />

      {progress < steps.length && (
        <Card className="mb-6 overflow-hidden">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="text-sm font-semibold">Get set up ({progress}/{steps.length})</p>
              <div className="mt-2 h-1.5 w-full max-w-xs rounded-full bg-panel-2">
                <div className="h-1.5 rounded-full bg-brand-600" style={{ width: `${(progress / steps.length) * 100}%` }} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {steps.map((s) => (
                <Link key={s.label} href={s.href} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs hover:bg-panel-2">
                  {s.done ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <Circle className="h-3.5 w-3.5 text-muted" />}
                  <span className={s.done ? "text-muted line-through" : ""}>{s.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </Card>
      )}

      {t.pendingApproval > 0 && (
        <Link href="/campaigns" className="mb-6 flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <Sparkles className="h-4 w-4 text-amber-500" />
          <span className="flex-1">
            <b>{t.pendingApproval}</b> AI-written email{t.pendingApproval === 1 ? " is" : "s are"} waiting for your review.
          </span>
          <span className="font-medium text-amber-700 dark:text-amber-300">Review →</span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Recruiters discovered" value={t.contacts} icon={<Users className="h-4 w-4" />} hint={`${t.companies} companies`} />
        <Stat label="Verified contacts" value={t.verified} icon={<ShieldCheck className="h-4 w-4" />} />
        <Stat label="Emails generated" value={t.generated} icon={<Sparkles className="h-4 w-4" />} />
        <Stat label="Emails sent" value={t.sent} icon={<Mail className="h-4 w-4" />} />
        <Stat label="Replies" value={t.replies} icon={<MessageSquareReply className="h-4 w-4" />} hint={`${stats.replyRate}% reply rate`} />
        <Stat label="Positive responses" value={t.positive} icon={<Star className="h-4 w-4" />} />
        <Stat label="Interviews" value={t.interviews} icon={<CalendarCheck className="h-4 w-4" />} />
        <Stat label="Pending follow-ups" value={t.pendingFollowUps} icon={<Clock className="h-4 w-4" />} />
        <Stat label="Awaiting approval" value={t.pendingApproval} icon={<MailCheck className="h-4 w-4" />} />
        <Stat label="Campaigns" value={stats.campaigns.length} icon={<Mail className="h-4 w-4" />} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Outreach activity" description="Emails sent and replies received, last 30 days" />
          <div className="p-4">
            <ActivityChart data={stats.days} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Reply breakdown" description="How recruiters responded" />
          <div className="p-4">
            {stats.categories.length ? <CategoryChart data={stats.categories} /> : <EmptyState title="No replies yet" description="Replies are classified automatically as they arrive." />}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Campaign performance" action={<Link href="/campaigns" className="text-xs font-medium text-brand-600">All campaigns</Link>} />
          {stats.campaigns.length ? (
            <div className="divide-y divide-line">
              {stats.campaigns.map((c) => (
                <Link key={c.id} href={`/campaigns/${c.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-panel-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name}</p>
                    <p className="text-xs text-muted">
                      {c.sent} sent · {c.replied} replied
                    </p>
                  </div>
                  <div className="hidden w-32 sm:block">
                    <div className="h-1.5 rounded-full bg-panel-2">
                      <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${c.replyRate}%` }} />
                    </div>
                    <p className="mt-1 text-right text-[11px] text-muted">{c.replyRate}% replies</p>
                  </div>
                  <CampaignStatusBadge value={c.status} />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState title="No campaigns yet" description="Create a campaign to send personalised emails to a group of recruiters." />
          )}
        </Card>
        <Card>
          <CardHeader title="Recent activity" />
          {activity.length ? (
            <ul className="divide-y divide-line">
              {activity.map((a) => (
                <li key={a.id} className="px-5 py-3">
                  <p className="text-sm">{a.message}</p>
                  <p className="text-xs text-muted">{formatDistanceToNow(a.createdAt, { addSuffix: true })}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Nothing yet" description="Your activity will show up here." />
          )}
        </Card>
      </div>
    </>
  );
}
