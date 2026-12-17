import type { EditableMessage } from "@/components/message-editor";

export function toEditable(m: {
  id: string; subject: string; bodyText: string; status: string; kind: string; followUpNumber: number; toEmail: string | null; attachResume: boolean;
  groundingWarnings: string[]; aiGenerated: boolean; scheduledFor: Date | null; sentAt: Date | null; error: string | null;
}): EditableMessage {
  return { ...m, scheduledFor: m.scheduledFor?.toISOString() ?? null, sentAt: m.sentAt?.toISOString() ?? null };
}
