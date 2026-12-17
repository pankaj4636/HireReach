"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Card, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";

const OAUTH_ERRORS: Record<string, string> = {
  oauth: "Google sign-in failed. Please try again.",
  oauth_state: "Your sign-in session expired. Please try again.",
  unverified: "Your Google email is not verified.",
};

export function AuthForm({ mode, googleEnabled }: { mode: "login" | "signup"; googleEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const error = params.get("error");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api(`/api/auth/${mode}`, { body: form });
      router.push(params.get("next") || (mode === "signup" ? "/onboarding" : "/dashboard"));
      router.refresh();
    } catch {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-sm p-6 sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="mt-1 text-sm text-muted">{mode === "login" ? "Sign in to continue your outreach." : "Start reaching recruiters in minutes."}</p>
      {error && <p className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600">{OAUTH_ERRORS[error] ?? "Something went wrong."}</p>}

      {googleEnabled && (
        <>
          <a href="/api/auth/google" className="mt-6 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-panel text-sm font-medium hover:bg-panel-2">
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
            </svg>
            Continue with Google
          </a>
          <div className="my-5 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      <form onSubmit={submit} className={googleEnabled ? "space-y-4" : "mt-6 space-y-4"}>
        {mode === "signup" && (
          <Field label="Full name">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" />
          </Field>
        )}
        <Field label="Email">
          <Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
        </Field>
        <Field label="Password" hint={mode === "signup" ? "At least 8 characters" : <Link href="/forgot-password" className="hover:underline">Forgot password?</Link>}>
          <Input
            required
            type="password"
            minLength={mode === "signup" ? 8 : 1}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={loading}>
          {mode === "login" ? "Sign in" : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            New to HireReach?{" "}
            <Link href="/signup" className="font-medium text-brand-600 hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-brand-600 hover:underline">
              Sign in
            </Link>
          </>
        )}
      </p>
      {mode === "signup" && (
        <p className="mt-4 text-center text-xs text-muted">
          By creating an account you agree to our <Link href="/terms" className="underline hover:text-fg">Terms</Link> and{" "}
          <Link href="/privacy" className="underline hover:text-fg">Privacy Policy</Link>.
        </p>
      )}
    </Card>
  );
}
