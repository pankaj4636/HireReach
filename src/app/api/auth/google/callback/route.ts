import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { oauthClient } from "@/lib/google";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const expected = jar.get("hr_oauth_state")?.value;
  jar.delete("hr_oauth_state");
  if (!expected || url.searchParams.get("state") !== expected || !url.searchParams.get("code"))
    return NextResponse.redirect(`${env.appUrl}/login?error=oauth_state`);

  try {
    const client = oauthClient("/api/auth/google/callback");
    const { tokens } = await client.getToken(url.searchParams.get("code")!);
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token!, audience: env.googleClientId });
    const p = ticket.getPayload();
    if (!p?.email || !p.email_verified) return NextResponse.redirect(`${env.appUrl}/login?error=unverified`);
    const email = p.email.toLowerCase();
    const user =
      (await db.user.findUnique({ where: { googleId: p.sub } })) ??
      (await db.user.upsert({
        where: { email },
        create: { email, name: p.name, image: p.picture, googleId: p.sub, emailVerifiedAt: new Date() },
        update: { googleId: p.sub, image: p.picture ?? undefined, emailVerifiedAt: new Date() },
      }));
    await createSession(user.id);
    return NextResponse.redirect(`${env.appUrl}/dashboard`);
  } catch (e) {
    log.error("auth.google_callback_failed", { error: (e as Error).message });
    return NextResponse.redirect(`${env.appUrl}/login?error=oauth`);
  }
}
