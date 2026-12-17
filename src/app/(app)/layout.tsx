import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { AppShell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [unread, gmail] = await Promise.all([
    db.emailThread.count({ where: { userId: user.id, unread: true } }),
    db.gmailAccount.findUnique({ where: { userId: user.id }, select: { status: true } }),
  ]);
  return (
    <AppShell user={{ name: user.name, email: user.email, image: user.image }} unread={unread} gmailConnected={gmail?.status === "connected"}>
      {children}
    </AppShell>
  );
}
