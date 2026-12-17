import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { errorResponse, HttpError, json, parseBody } from "@/lib/api";

const Body = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function POST(req: Request) {
  try {
    const { name, email, password } = await parseBody(req, Body);
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) throw new HttpError(409, "An account with this email already exists. Try signing in.");
    const user = await db.user.create({ data: { name, email, passwordHash: await hashPassword(password) } });
    await createSession(user.id);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
