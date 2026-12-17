import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { LOGIN_SCOPES, oauthClient } from "@/lib/google";
import { randomToken } from "@/lib/crypto";
import { errorResponse } from "@/lib/api";

export async function GET() {
  try {
    const state = randomToken(16);
    (await cookies()).set("hr_oauth_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
    const url = oauthClient("/api/auth/google/callback").generateAuthUrl({ scope: LOGIN_SCOPES, state, prompt: "select_account" });
    return NextResponse.redirect(url);
  } catch (e) {
    return errorResponse(e);
  }
}
