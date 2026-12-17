import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { errorResponse, HttpError, json, parseBody } from "@/lib/api";
import { consumeToken } from "@/lib/tokens";

const Body = z.object({ token: z.string().min(10), password: z.string().min(8, "Password must be at least 8 characters").max(200) });

export async function POST(req: Request) {
  try {
    const { token, password } = await parseBody(req, Body);
    const userId = await consumeToken(token, "reset_password");
    if (!userId) throw new HttpError(400, "This reset link is invalid or has expired. Request a new one.");
    await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(password), emailVerifiedAt: new Date() } });
    await db.session.deleteMany({ where: { userId } }); // sign out everywhere
    await createSession(userId);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
