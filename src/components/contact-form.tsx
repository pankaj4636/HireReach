"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input, Modal, Textarea } from "./ui";
import { api } from "@/lib/client";

export interface ContactFormValues {
  fullName: string;
  title: string;
  email: string;
  companyName: string;
  companyDomain: string;
  linkedinUrl: string;
  location: string;
  notes: string;
  sourceUrl: string;
}

export function ContactFormModal({
  open,
  onClose,
  initial,
  companyId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initial?: Partial<ContactFormValues>;
  companyId?: string;
  onSaved?: (id: string) => void;
}) {
  const router = useRouter();
  const [v, setV] = useState<ContactFormValues>({
    fullName: "", title: "", email: "", companyName: "", companyDomain: "", linkedinUrl: "", location: "", notes: "", sourceUrl: "", ...initial,
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof ContactFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const c = await api<{ id: string }>("/api/contacts", {
        body: {
          fullName: v.fullName,
          title: v.title || null,
          email: v.email || null,
          companyId: companyId ?? null,
          companyName: v.companyName || null,
          companyDomain: v.companyDomain || null,
          linkedinUrl: v.linkedinUrl || null,
          location: v.location || null,
          notes: v.notes || null,
          sourceUrls: v.sourceUrl ? [v.sourceUrl] : [],
          source: "MANUAL",
        },
      });
      toast.success("Contact saved");
      onSaved?.(c.id);
      onClose();
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add recruiter"
      description="Only add contact details you found publicly or were given directly."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button form="contact-form" type="submit" loading={saving}>Save contact</Button>
        </>
      }
    >
      <form id="contact-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name *"><Input required value={v.fullName} onChange={set("fullName")} /></Field>
        <Field label="Designation"><Input value={v.title} onChange={set("title")} placeholder="Technical Recruiter" /></Field>
        <Field label="Email"><Input type="email" value={v.email} onChange={set("email")} /></Field>
        <Field label="LinkedIn / profile URL"><Input value={v.linkedinUrl} onChange={set("linkedinUrl")} /></Field>
        {!companyId && (
          <>
            <Field label="Company"><Input value={v.companyName} onChange={set("companyName")} /></Field>
            <Field label="Company domain"><Input value={v.companyDomain} onChange={set("companyDomain")} placeholder="acme.com" /></Field>
          </>
        )}
        <Field label="Location"><Input value={v.location} onChange={set("location")} /></Field>
        <Field label="Where did you find this?"><Input value={v.sourceUrl} onChange={set("sourceUrl")} placeholder="https://…" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={v.notes} onChange={set("notes")} /></Field>
      </form>
    </Modal>
  );
}
