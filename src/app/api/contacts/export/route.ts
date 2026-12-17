import Papa from "papaparse";
import { db } from "@/lib/db";
import { authed } from "@/lib/api";
import { contactWhere } from "@/lib/contacts";

export const GET = authed(async ({ req, user }) => {
  const rows = await db.contact.findMany({ where: contactWhere(user.id, new URL(req.url)), include: { company: true }, orderBy: { fullName: "asc" } });
  const csv = Papa.unparse(
    rows.map((c) => ({
      name: c.fullName,
      email: c.email ?? "",
      title: c.title ?? "",
      company: c.company?.name ?? "",
      domain: c.company?.domain ?? "",
      email_status: c.emailStatus,
      source: c.source,
      source_urls: c.sourceUrls.join(" "),
      status: c.status,
      last_contacted: c.lastContactedAt?.toISOString() ?? "",
      next_follow_up: c.nextFollowUpAt?.toISOString() ?? "",
      tags: c.tags.join(";"),
      notes: c.notes ?? "",
    })),
  );
  return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="hirereach-contacts.csv"' } });
});
