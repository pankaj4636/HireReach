"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Button, Card, Field, Input } from "@/components/ui";
import { api } from "@/lib/client";

function ResetForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  return (
    <Card className="w-full max-w-sm p-6 sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight">Choose a new password</h1>
      <form className="mt-6 space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        if (password !== confirm) return toast.error("Passwords don't match");
        setLoading(true);
        try {
          await api("/api/auth/reset", { body: { token, password } });
          toast.success("Password updated");
          router.push("/dashboard");
        } finally { setLoading(false); }
      }}>
        <Field label="New password" hint="At least 8 characters"><Input required type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Confirm password"><Input required type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" /></Field>
        <Button type="submit" className="w-full" loading={loading} disabled={!token}>Update password</Button>
        {!token && <p className="text-xs text-red-500">This link is missing its token. Request a new reset email.</p>}
      </form>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return <Suspense><ResetForm /></Suspense>;
}
