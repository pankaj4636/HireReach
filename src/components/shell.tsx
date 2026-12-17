"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import {
  BarChart3, Briefcase, Building2, FileText, Inbox, LogOut, Menu, Moon, Search, Send, Settings, Sun, Users, X, Sparkles, Monitor,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { api } from "@/lib/client";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { href: "/discover", label: "Discover", icon: Search },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/contacts", label: "Recruiter CRM", icon: Users },
  { href: "/campaigns", label: "Campaigns", icon: Send },
  { href: "/inbox", label: "Inbox", icon: Inbox, badgeKey: "unread" as const },
  { href: "/opportunities", label: "Opportunities", icon: Briefcase },
  { href: "/resume", label: "Resume & profile", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="h-8 w-8" />;
  const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <button onClick={() => setTheme(next)} className="rounded-lg p-2 text-muted hover:bg-panel-2 hover:text-fg" title={`Theme: ${theme}`} aria-label="Toggle theme">
      <Icon className="h-4 w-4" />
    </button>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-md shadow-brand-600/30">
        <Sparkles className="h-4 w-4" />
      </span>
      HireReach
    </span>
  );
}

export function AppShell({
  user,
  unread,
  gmailConnected,
  emailVerified,
  children,
}: {
  user: { name: string | null; email: string; image: string | null };
  unread: number;
  gmailConnected: boolean;
  emailVerified: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3">
      {NAV.map((n) => {
        const active = path === n.href || path.startsWith(n.href + "/");
        return (
          <Link
            key={n.href}
            href={n.href}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-brand-500/10 text-brand-700 dark:text-brand-300" : "text-muted hover:bg-panel-2 hover:text-fg",
            )}
          >
            <n.icon className="h-4 w-4" />
            <span className="flex-1">{n.label}</span>
            {n.badgeKey && unread > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-white">{unread}</span>}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="border-t border-line p-3">
      {!gmailConnected && (
        <Link href="/settings#gmail" className="mb-2 block rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          Connect Gmail to start sending →
        </Link>
      )}
      <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
        {user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.image} alt="" className="h-8 w-8 rounded-full" />
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-500/15 text-xs font-semibold text-brand-700 dark:text-brand-300">{initials(user.name ?? user.email)}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user.name ?? "You"}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
        </div>
        <ThemeToggle />
        <button
          className="rounded-lg p-2 text-muted hover:bg-panel-2 hover:text-fg"
          title="Sign out"
          aria-label="Sign out"
          onClick={async () => {
            await api("/api/auth/logout", { method: "POST" });
            router.push("/login");
          }}
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-1 flex gap-3 px-2 text-[11px] text-muted">
        <Link href="/privacy" className="hover:text-fg">Privacy</Link>
        <Link href="/terms" className="hover:text-fg">Terms</Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-panel lg:flex">
        <div className="flex h-16 items-center px-6">
          <Link href="/dashboard">
            <Logo />
          </Link>
        </div>
        {nav}
        {footer}
      </aside>

      {/* mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-panel/90 px-4 backdrop-blur lg:hidden">
        <Link href="/dashboard">
          <Logo />
        </Link>
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-panel-2" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-panel" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-14 items-center justify-between px-5">
              <Logo />
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-panel-2" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}

      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {!emailVerified && <VerifyBanner email={user.email} />}
          {children}
        </div>
      </main>
    </div>
  );
}

function VerifyBanner({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  return (
    <div className="mb-6 flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm sm:flex-row sm:items-center">
      <span className="flex-1">Confirm <b>{email}</b> to launch campaigns. Check your inbox for the link.</span>
      <button
        className="font-medium text-amber-700 hover:underline disabled:opacity-60 dark:text-amber-300"
        disabled={sent}
        onClick={async () => {
          await api("/api/auth/resend-verification", { method: "POST" });
          setSent(true);
        }}
      >
        {sent ? "Sent ✓" : "Resend email"}
      </button>
    </div>
  );
}
