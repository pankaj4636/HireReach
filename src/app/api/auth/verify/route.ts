import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { consumeToken } from "@/lib/tokens";

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const userId = token ? await consumeToken(token, "verify_email") : null;
  if (!userId) return NextResponse.redirect(`${env.appUrl}/dashboard?verified=invalid`);
  await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  return NextResponse.redirect(`${env.appUrl}/dashboard?verified=1`);
}
