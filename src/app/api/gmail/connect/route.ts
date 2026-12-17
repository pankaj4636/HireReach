import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { GMAIL_SCOPES, oauthClient } from "@/lib/google";
import { randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${env.appUrl}/login`);
  if (!env.googleConfigured) return NextResponse.redirect(`${env.appUrl}/settings?gmail=not_configured`);
  const state = randomToken(16);
  (await cookies()).set("hr_gmail_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  const url = oauthClient("/api/gmail/callback").generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // guarantees a refresh token
    include_granted_scopes: true,
    scope: GMAIL_SCOPES,
    state,
    login_hint: user.email,
  });
  return NextResponse.redirect(url);
}
