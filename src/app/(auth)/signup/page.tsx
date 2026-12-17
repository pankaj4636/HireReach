import { Suspense } from "react";
import { env } from "@/lib/env";
import { AuthForm } from "../auth-form";

export const metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default function SignupPage() {
  return (
    <Suspense>
      <AuthForm mode="signup" googleEnabled={env.googleConfigured} />
    </Suspense>
  );
}
