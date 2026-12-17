"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ArrowLeft, Inbox, Paperclip, RefreshCw, Send, Sparkles } from "lucide-react";
import { Button, Card, Checkbox, EmptyState, Input, Select, Spinner, Textarea } from "@/components/ui";
import { CategoryBadge } from "@/components/status";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

const CATEGORIES = ["INTERESTED", "INTERVIEW", "REFERRAL", "NEEDS_INFO", "REJECTED", "OUT_OF_OFFICE", "UNSUBSCRIBE", "BOUNCE", "OTHER"];
const label = (c: string) => c.replace(/_/g, " ").toLowerCase().replace(/^\w/, (x) => x.toUpperCase());

interface ThreadRow {
  id: string; subject: string; unread: boolean; hasReply: boolean; category: string | null; lastMessageAt: string;
  contact: { id: string; fullName: string; title: string | null; company: string | null } | null; preview: string; lastDirection: string;
}
interface ThreadDetail {
  id: string; subject: string; category: string | null; categoryReason: string | null; status: string;
  contact: { id: string; fullName: string; title: string | null; email: string | null; company: { name: string } | null } | null;
  messages: { id: string; direction: string; subject: string; bodyText: string; fromEmail: string | null; sentAt: string | null; receivedAt: string | null; createdAt: string; status: string; kind: string }[];
}

export function InboxClient({ threads, initialThreadId, category, gmailConnected, lastSyncedAt, aiEnabled }: {
  threads: ThreadRow[]; initialThreadId: string | null; category: string; gmailConnected: boolean; lastSyncedAt: string | null; aiEnabled: boolean;
}) {
  const router = useRouter();
  const [active, setActive] = useState<string | null>(initialThreadId ?? threads.find((t) => t.hasReply)?.id ?? null);
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [reply, setReply] = useState("");
  const [attach, setAttach] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialThreadId));

  const load = useCallback(async (id: string) => {
    setLoading(true);
    try {
      setDetail(await api<ThreadDetail>(`/api/threads/${id}`));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (active) {
      load(active);
      setReply("");
    }
  }, [active, load]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="w-auto" value={category} onChange={(e) => router.push(`/inbox${e.target.value ? `?category=${e.target.value}` : ""}`)}>
          <option value="">All conversations</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
        </Select>
        <span className="text-xs text-muted">{lastSyncedAt ? `Synced ${formatDistanceToNow(new Date(lastSyncedAt), { addSuffix: true })}` : gmailConnected ? "Not synced yet" : "Gmail not connected"}</span>
        <Button className="ml-auto" variant="outline" size="sm" loading={syncing} disabled={!gmailConnected} onClick={async () => {
          setSyncing(true);
          try {
            const r = await api<{ newReplies: number }>("/api/gmail/sync", { method: "POST" });
            toast.success(r.newReplies ? `${r.newReplies} new repl${r.newReplies === 1 ? "y" : "ies"}` : "Up to date");
            router.refresh();
            if (active) load(active);
          } finally { setSyncing(false); }
        }}><RefreshCw className="h-3.5 w-3.5" /> Sync now</Button>
      </div>

      <Card className="grid min-h-[70vh] overflow-hidden lg:grid-cols-[360px_1fr]">
        {/* thread list */}
        <div className={cn("border-r border-line", mobileShowThread && "hidden lg:block")}>
          {threads.length === 0 ? (
            <EmptyState icon={<Inbox className="h-5 w-5" />} title="No conversations yet" description="Emails you send through HireReach and recruiters' replies appear here." />
          ) : (
            <ul className="scrollbar-thin max-h-[75vh] divide-y divide-line overflow-y-auto">
              {threads.map((t) => (
                <li key={t.id}>
                  <button onClick={() => { setActive(t.id); setMobileShowThread(true); }}
                    className={cn("w-full px-4 py-3 text-left hover:bg-panel-2", active === t.id && "bg-brand-500/5")}>
                    <div className="flex items-center gap-2">
                      {t.unread && <span className="h-2 w-2 flex-none rounded-full bg-brand-600" />}
                      <p className={cn("flex-1 truncate text-sm", t.unread ? "font-semibold" : "font-medium")}>{t.contact?.fullName ?? "Unknown"}</p>
                      <span className="text-[11px] text-muted">{formatDistanceToNow(new Date(t.lastMessageAt))}</span>
                    </div>
                    <p className="truncate text-xs text-muted">{t.contact?.company ?? ""}{t.contact?.company && " · "}{t.subject}</p>
                    <div className="mt-1 flex items-center gap-2">
                      {t.category ? <CategoryBadge value={t.category} /> : <span className="text-[11px] text-muted">{t.hasReply ? "Replied" : "Awaiting reply"}</span>}
                      <p className="truncate text-xs text-muted">{t.lastDirection === "OUTBOUND" ? "You: " : ""}{t.preview}</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* conversation */}
        <div className={cn("flex min-w-0 flex-col", !mobileShowThread && "hidden lg:flex")}>
          {!active ? (
            <EmptyState title="Select a conversation" />
          ) : loading && !detail ? (
            <div className="grid flex-1 place-items-center"><Spinner /></div>
          ) : detail ? (
            <>
              <div className="flex flex-wrap items-start gap-3 border-b border-line px-5 py-4">
                <button className="rounded p-1 hover:bg-panel-2 lg:hidden" onClick={() => setMobileShowThread(false)} aria-label="Back"><ArrowLeft className="h-4 w-4" /></button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{detail.subject}</p>
                  {detail.contact && (
                    <Link href={`/contacts/${detail.contact.id}`} className="text-xs text-muted hover:underline">
                      {detail.contact.fullName}{detail.contact.title && ` · ${detail.contact.title}`}{detail.contact.company && ` · ${detail.contact.company.name}`}
                    </Link>
                  )}
                  {detail.categoryReason && <p className="mt-1 text-[11px] text-muted">AI: {detail.categoryReason}</p>}
                </div>
                <Select className="w-auto" value={detail.category ?? ""} onChange={async (e) => {
                  await api(`/api/threads/${detail.id}`, { method: "PATCH", body: { category: e.target.value || null } });
                  toast.success("Updated");
                  load(detail.id);
                  router.refresh();
                }}>
                  <option value="">Unclassified</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
                </Select>
              </div>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto bg-bg/50 p-5">
                {detail.messages.map((m) => (
                  <div key={m.id} className={cn("max-w-[85%] rounded-2xl border p-4", m.direction === "INBOUND" ? "border-line bg-panel" : "ml-auto border-brand-500/20 bg-brand-500/5")}>
                    <div className="mb-1 flex items-center gap-2 text-[11px] text-muted">
                      <span className="font-medium text-fg">{m.direction === "INBOUND" ? (m.fromEmail ?? "Recruiter") : "You"}</span>
                      {new Date(m.receivedAt ?? m.sentAt ?? m.createdAt).toLocaleString()}
                      {m.status !== "SENT" && m.status !== "RECEIVED" && <span className="text-amber-600">({label(m.status)})</span>}
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.bodyText}</p>
                  </div>
                ))}
              </div>
              <div className="border-t border-line p-4">
                <Textarea rows={5} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Input className="max-w-xs" value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Optional: guide the AI (e.g. accept the call)" />
                  <Button variant="outline" size="sm" disabled={!aiEnabled} loading={busy === "suggest"} onClick={async () => {
                    setBusy("suggest");
                    try { setReply((await api<{ body: string }>(`/api/threads/${detail.id}/suggest`, { body: { instruction } })).body); } finally { setBusy(null); }
                  }}><Sparkles className="h-3.5 w-3.5" /> Suggest reply</Button>
                  <label className="flex items-center gap-1.5 text-xs text-muted"><Checkbox checked={attach} onChange={(e) => setAttach(e.target.checked)} /><Paperclip className="h-3 w-3" /> Attach resume</label>
                  <Button className="ml-auto" size="sm" disabled={!reply.trim() || !gmailConnected} loading={busy === "send"} onClick={async () => {
                    if (/\bTODO:/i.test(reply)) return toast.error("Fill in the TODO lines before sending");
                    setBusy("send");
                    try {
                      await api(`/api/threads/${detail.id}/reply`, { body: { body: reply, attachResume: attach } });
                      toast.success("Reply sent");
                      setReply("");
                      load(detail.id);
                      router.refresh();
                    } finally { setBusy(null); }
                  }}><Send className="h-3.5 w-3.5" /> Send</Button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
