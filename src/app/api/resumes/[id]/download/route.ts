import { db } from "@/lib/db";
import { authed, notFound } from "@/lib/api";

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const r = await db.resume.findFirst({ where: { id: params.id, userId: user.id } });
  if (!r) notFound("Resume");
  return new Response(Buffer.from(r.data), {
    headers: {
      "Content-Type": r.mimeType,
      "Content-Disposition": `inline; filename="${r.fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
});
