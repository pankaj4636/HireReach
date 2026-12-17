import { db } from "@/lib/db";
import { authed, HttpError, parseBody } from "@/lib/api";
import { CompanyInput, upsertCompany } from "@/lib/companies";

export const GET = authed(async ({ req, user }) => {
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim();
  const watch = url.searchParams.get("watchlist") === "1";
  return db.company.findMany({
    where: {
      userId: user.id,
      watchlisted: watch ? true : undefined,
      OR: q ? [{ name: { contains: q, mode: "insensitive" } }, { domain: { contains: q, mode: "insensitive" } }, { industry: { contains: q, mode: "insensitive" } }] : undefined,
    },
    include: { _count: { select: { contacts: true, opportunities: true } } },
    orderBy: [{ watchlisted: "desc" }, { updatedAt: "desc" }],
    take: 500,
  });
});

export const POST = authed(async ({ req, user }) => {
  const body = await parseBody(req, CompanyInput);
  if (!body.name) throw new HttpError(400, "Name is required");
  return upsertCompany(user.id, body);
});
