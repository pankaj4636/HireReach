import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { errorResponse, HttpError, json, parseBody } from "@/lib/api";

const Body = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function POST(req: Request) {
  try {
    const { email, password } = await parseBody(req, Body);
    const user = await db.user.findUnique({ where: { email } });
    if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash)))
      throw new HttpError(401, user && !user.passwordHash ? "This account uses Google sign-in." : "Incorrect email or password.");
    await createSession(user.id);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
