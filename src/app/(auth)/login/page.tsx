import { Suspense } from "react";
import { env } from "@/lib/env";
import { AuthForm } from "../auth-form";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <Suspense>
      <AuthForm mode="login" googleEnabled={env.googleConfigured} />
    </Suspense>
  );
}
