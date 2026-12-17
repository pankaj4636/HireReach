import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { GMAIL_SCOPES, oauthClient } from "@/lib/google";
import { encrypt } from "@/lib/crypto";
import { env } from "@/lib/env";
import { logActivity } from "@/lib/activity";
import { log } from "@/lib/log";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(`${env.appUrl}/login`);
  const url = new URL(req.url);
  const jar = await cookies();
  const expected = jar.get("hr_gmail_state")?.value;
  jar.delete("hr_gmail_state");
  if (url.searchParams.get("error")) return NextResponse.redirect(`${env.appUrl}/settings?gmail=denied`);
  if (!expected || url.searchParams.get("state") !== expected) return NextResponse.redirect(`${env.appUrl}/settings?gmail=state`);

  try {
    const client = oauthClient("/api/gmail/callback");
    const { tokens } = await client.getToken(url.searchParams.get("code")!);
    const granted = (tokens.scope ?? "").split(" ");
    const missing = GMAIL_SCOPES.filter((s) => s.startsWith("https://") && !granted.includes(s));
    if (missing.length) return NextResponse.redirect(`${env.appUrl}/settings?gmail=scopes`);
    if (!tokens.refresh_token) return NextResponse.redirect(`${env.appUrl}/settings?gmail=no_refresh`);
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token!, audience: env.googleClientId });
    const email = ticket.getPayload()?.email?.toLowerCase();
    if (!email) throw new Error("No email on Google account");

    const data = {
      email,
      accessTokenEnc: encrypt(tokens.access_token!),
      refreshTokenEnc: encrypt(tokens.refresh_token),
      expiresAt: new Date(tokens.expiry_date ?? Date.now() + 3500_000),
      scope: tokens.scope ?? "",
      status: "connected",
      lastError: null,
    };
    await db.gmailAccount.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    await logActivity(user.id, "gmail.connected", `Connected Gmail ${email}`);
    return NextResponse.redirect(`${env.appUrl}/settings?gmail=connected`);
  } catch (e) {
    log.error("gmail.callback_failed", { error: (e as Error).message });
    return NextResponse.redirect(`${env.appUrl}/settings?gmail=error`);
  }
}
