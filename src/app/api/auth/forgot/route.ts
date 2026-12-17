import { z } from "zod";
import { db } from "@/lib/db";
import { errorResponse, json, parseBody } from "@/lib/api";
import { clientIp, LIMITS, rateLimit } from "@/lib/ratelimit";
import { sendPasswordResetEmail } from "@/lib/tokens";

const Body = z.object({ email: z.string().trim().toLowerCase().email() });

/** Always answers the same way so it can't be used to discover which emails have accounts. */
export async function POST(req: Request) {
  try {
    const { email } = await parseBody(req, Body);
    await rateLimit(`reset:${await clientIp()}`, LIMITS.passwordReset.limit, LIMITS.passwordReset.window);
    const user = await db.user.findUnique({ where: { email } });
    if (user) await sendPasswordResetEmail(user);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
