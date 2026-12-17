"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, FileDown, Paperclip, RefreshCw, Send, Trash2 } from "lucide-react";
import { Button, Card, Input, Textarea } from "./ui";
import { MessageStatusBadge } from "./status";
import { api } from "@/lib/client";

export interface EditableMessage {
  id: string;
  subject: string;
  bodyText: string;
  status: string;
  kind: string;
  followUpNumber: number;
  toEmail: string | null;
  attachResume: boolean;
  groundingWarnings: string[];
  aiGenerated: boolean;
  scheduledFor: string | null;
  sentAt: string | null;
  error: string | null;
}

const EDITABLE = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED", "FAILED"];

export function MessageEditor({ message, compact, allowSendNow = true, onChange }: { message: EditableMessage; compact?: boolean; allowSendNow?: boolean; onChange?: () => void }) {
  const router = useRouter();
  const [subject, setSubject] = useState(message.subject);
  const [body, setBody] = useState(message.bodyText);
  const [busy, setBusy] = useState<string | null>(null);
  const dirty = subject !== message.subject || body !== message.bodyText;
  const editable = EDITABLE.includes(message.status);

  const refresh = () => {
    onChange?.();
    router.refresh();
  };
  async function run(name: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(name);
    try {
      await fn();
      if (ok) toast.success(ok);
      refresh();
    } catch {
      /* toast shown by api() */
    } finally {
      setBusy(null);
    }
  }
  const save = () => api(`/api/messages/${message.id}`, { method: "PATCH", body: { subject, bodyText: body } });

  return (
    <Card className={compact ? "border-line" : ""}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <MessageStatusBadge value={message.status} />
        <span className="text-xs text-muted">
          {message.kind === "FOLLOW_UP" ? `Follow-up #${message.followUpNumber}` : message.kind === "REPLY" ? "Reply" : "First email"}
          {message.toEmail && <> · to <span className="font-mono">{message.toEmail}</span></>}
          {message.scheduledFor && message.status === "SCHEDULED" && <> · sends {new Date(message.scheduledFor).toLocaleString()}</>}
          {message.sentAt && <> · sent {new Date(message.sentAt).toLocaleString()}</>}
        </span>
        {message.attachResume && <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted"><Paperclip className="h-3 w-3" /> Resume attached</span>}
      </div>
      {message.groundingWarnings.length > 0 && editable && (
        <div className="flex gap-2 border-b border-amber-500/20 bg-amber-500/5 px-4 py-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" />
          <ul>{message.groundingWarnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      {message.error && <p className="border-b border-line bg-red-500/5 px-4 py-2 text-xs text-red-600">{message.error}</p>}
      <div className="space-y-3 p-4">
        {editable ? (
          <>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} className="font-medium" aria-label="Subject" />
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={compact ? 8 : 12} aria-label="Body" />
          </>
        ) : (
          <>
            <p className="text-sm font-medium">{message.subject}</p>
            <p className="whitespace-pre-wrap text-sm text-fg/90">{message.bodyText}</p>
          </>
        )}
      </div>
      {editable && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
          {dirty && <Button size="sm" variant="outline" loading={busy === "save"} onClick={() => run("save", save, "Saved")}>Save changes</Button>}
          {message.status === "PENDING_APPROVAL" && (
            <Button size="sm" loading={busy === "approve"} onClick={() => run("approve", async () => { if (dirty) await save(); await api("/api/messages/approve", { body: { ids: [message.id] } }); }, "Approved")}>
              <Check className="h-3.5 w-3.5" /> Approve
            </Button>
          )}
          {allowSendNow && (
            <Button size="sm" variant={message.status === "PENDING_APPROVAL" ? "outline" : "primary"} loading={busy === "send"}
              onClick={() => confirm(`Send this email to ${message.toEmail} now from your Gmail?`) && run("send", async () => { if (dirty) await save(); await api(`/api/messages/${message.id}/send`, { method: "POST" }); }, "Email sent")}>
              <Send className="h-3.5 w-3.5" /> Send now
            </Button>
          )}
          <Button size="sm" variant="ghost" loading={busy === "draft"} onClick={() => run("draft", async () => { if (dirty) await save(); await api(`/api/messages/${message.id}/draft`, { method: "POST" }); }, "Saved to Gmail drafts")}>
            <FileDown className="h-3.5 w-3.5" /> Gmail draft
          </Button>
          {message.aiGenerated && (
            <Button size="sm" variant="ghost" loading={busy === "regen"} onClick={() => run("regen", () => api(`/api/messages/${message.id}/regenerate`, { method: "POST" }), "Regenerated")}>
              <RefreshCw className="h-3.5 w-3.5" /> Regenerate
            </Button>
          )}
          <Button size="sm" variant="ghost" className="ml-auto" loading={busy === "del"} onClick={() => run("del", () => api(`/api/messages/${message.id}`, { method: "DELETE" }), "Discarded")}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </Card>
  );
}

