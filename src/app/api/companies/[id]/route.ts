import { db } from "@/lib/db";
import { authed, notFound, parseBody } from "@/lib/api";
import { normalizeDomain } from "@/lib/utils";
import { CompanyInput } from "@/lib/companies";

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const c = await db.company.findFirst({
    where: { id: params.id, userId: user.id },
    include: { contacts: { orderBy: { createdAt: "desc" } }, opportunities: { orderBy: { createdAt: "desc" } } },
  });
  return c ?? notFound("Company");
});

export const PATCH = authed<{ id: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, CompanyInput.partial());
  const c = await db.company.findFirst({ where: { id: params.id, userId: user.id } });
  if (!c) notFound("Company");
  const domain = body.domain !== undefined ? normalizeDomain(body.domain) : undefined;
  return db.company.update({ where: { id: c.id }, data: { ...body, domain } });
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const res = await db.company.deleteMany({ where: { id: params.id, userId: user.id } });
  if (!res.count) notFound("Company");
  return { ok: true };
});
