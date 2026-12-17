import { db } from "@/lib/db";
import { authed, notFound } from "@/lib/api";
import { getResumeFile } from "@/lib/storage";

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const r = await db.resume.findFirst({ where: { id: params.id, userId: user.id } });
  if (!r) notFound("Resume");
  return new Response(new Uint8Array(await getResumeFile(r)), {
    headers: {
      "Content-Type": r.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(r.fileName)}"`,
      "Cache-Control": "private, no-store",
    },
  });
});
