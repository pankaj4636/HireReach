import Papa from "papaparse";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError } from "@/lib/api";
import { ContactInput, saveContact } from "@/lib/contacts";
import { logActivity } from "@/lib/activity";

export const maxDuration = 120;

/** Flexible header mapping so exports from LinkedIn/Apollo/Hunter/spreadsheets import cleanly. */
const MAP: Record<string, keyof ContactInput | "first" | "last" | "website"> = {
  name: "fullName", "full name": "fullName", fullname: "fullName", "contact name": "fullName",
  "first name": "first", firstname: "first", first: "first", "last name": "last", lastname: "last", last: "last", surname: "last",
  email: "email", "email address": "email", "e-mail": "email", "work email": "email",
  title: "title", "job title": "title", position: "title", designation: "title", role: "title",
  company: "companyName", "company name": "companyName", organization: "companyName", organisation: "companyName",
  domain: "companyDomain", "company domain": "companyDomain", website: "website", "company website": "website",
  linkedin: "linkedinUrl", "linkedin url": "linkedinUrl", "person linkedin url": "linkedinUrl", "profile url": "linkedinUrl",
  location: "location", city: "location", notes: "notes", note: "notes", department: "department", seniority: "seniority",
  source: "sourceUrls", "source url": "sourceUrls", tags: "tags",
};

export const POST = authed(async ({ req, user }) => {
  await limitUser(user.id, "import");
  const form = await req.formData();
  const file = form.get("file");
  const text = file instanceof File ? await file.text() : String(form.get("csv") ?? "");
  if (!text.trim()) throw new HttpError(400, "Empty CSV");
  if (text.length > 5_000_000) throw new HttpError(400, "CSV too large (max 5 MB)");
  const tag = String(form.get("tag") ?? "").trim();

  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase() });
  const rows = parsed.data.slice(0, 5000);
  let created = 0;
  let updated = 0;
  const errors: { row: number; error: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const o: Record<string, string> = {};
    for (const [h, v] of Object.entries(raw)) {
      const k = MAP[h];
      if (k && v?.trim()) o[k] = v.trim();
    }
    const fullName = o.fullName || [o.first, o.last].filter(Boolean).join(" ") || (o.email ? o.email.split("@")[0] : "");
    const input = ContactInput.safeParse({
      fullName,
      firstName: o.first || null,
      lastName: o.last || null,
      email: o.email || null,
      title: o.title || null,
      companyName: o.companyName || null,
      companyDomain: o.companyDomain || o.website || null,
      linkedinUrl: o.linkedinUrl || null,
      location: o.location || null,
      notes: o.notes || null,
      department: o.department || null,
      seniority: o.seniority || null,
      sourceUrls: o.sourceUrls ? [o.sourceUrls] : [],
      tags: [...(o.tags ? o.tags.split(/[;,|]/).map((t) => t.trim()).filter(Boolean) : []), ...(tag ? [tag] : [])],
      source: "CSV",
    });
    if (!input.success) {
      errors.push({ row: i + 2, error: input.error.issues[0]?.message ?? "Invalid row" });
      continue;
    }
    try {
      const r = await saveContact(user.id, input.data);
      if (r.created) created++;
      else updated++;
    } catch (e) {
      errors.push({ row: i + 2, error: (e as Error).message });
    }
  }
  await logActivity(user.id, "contacts.imported", `Imported ${created} contacts from CSV (${updated} updated, ${errors.length} skipped)`);
  return { created, updated, skipped: errors.length, errors: errors.slice(0, 50), total: rows.length };
});
