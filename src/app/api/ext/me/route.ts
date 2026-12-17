import { db } from "@/lib/db";
import { authed } from "@/lib/api";

export const GET = authed(async ({ user }) => {
  const [contacts, companies] = await Promise.all([db.contact.count({ where: { userId: user.id } }), db.company.count({ where: { userId: user.id } })]);
  return { name: user.name, email: user.email, contacts, companies };
});
