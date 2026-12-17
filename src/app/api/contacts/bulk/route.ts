import { z } from "zod";
import { db } from "@/lib/db";
import { authed, parseBody } from "@/lib/api";
import { ContactInput, saveContact } from "@/lib/contacts";
import { logActivity } from "@/lib/activity";
import { addDoNotContact } from "@/lib/outreach/compliance";

const Save = z.object({ action: z.literal("save"), contacts: z.array(ContactInput).min(1).max(500) });
const Update = z.object({
  action: z.enum(["delete", "tag", "status", "dnc"]),
  ids: z.array(z.string()).min(1).max(2000),
  tag: z.string().optional(),
  status: z.enum(["NEW", "QUEUED", "CONTACTED", "REPLIED", "INTERESTED", "INTERVIEW", "REFERRAL", "REJECTED"]).optional(),
});
const Body = z.union([Save, Update]);

export const POST = authed(async ({ req, user }) => {
  const body = await parseBody(req, Body);
  if (body.action === "save") {
    let created = 0;
    let updated = 0;
    const ids: string[] = [];
    for (const c of body.contacts) {
      const r = await saveContact(user.id, c);
      ids.push(r.contact.id);
      if (r.created) created++;
      else updated++;
    }
    await logActivity(user.id, "contacts.saved", `Saved ${created} new contacts (${updated} updated)`);
    return { created, updated, ids };
  }
  const where = { id: { in: body.ids }, userId: user.id };
  switch (body.action) {
    case "delete":
      return { count: (await db.contact.deleteMany({ where })).count };
    case "status":
      return { count: (await db.contact.updateMany({ where, data: { status: body.status } })).count };
    case "tag": {
      const list = await db.contact.findMany({ where, select: { id: true, tags: true } });
      for (const c of list)
        if (body.tag && !c.tags.includes(body.tag)) await db.contact.update({ where: { id: c.id }, data: { tags: [...c.tags, body.tag] } });
      return { count: list.length };
    }
    case "dnc": {
      const list = await db.contact.findMany({ where, select: { email: true } });
      for (const c of list) if (c.email) await addDoNotContact(user.id, c.email, "Bulk marked by user");
      return { count: list.length };
    }
  }
});
