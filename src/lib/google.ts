import { OAuth2Client } from "google-auth-library";
import { gmail_v1, gmail as gmailApi } from "@googleapis/gmail";
import type { GmailAccount } from "@prisma/client";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";
import { env } from "./env";
import { HttpError } from "./api";
import { log } from "./log";

export const LOGIN_SCOPES = ["openid", "email", "profile"];
/** Least-privilege Gmail scopes: send mail, create drafts, read threads to detect replies. */
export const GMAIL_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.readonly",
];

export function oauthClient(redirectPath: string) {
  if (!env.googleConfigured) throw new HttpError(503, "Google OAuth is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).");
  return new OAuth2Client(env.googleClientId, env.googleClientSecret, `${env.appUrl}${redirectPath}`);
}

export async function gmailClientFor(userId: string): Promise<{ gmail: gmail_v1.Gmail; account: GmailAccount }> {
  const account = await db.gmailAccount.findUnique({ where: { userId } });
  if (!account || account.status === "revoked") throw new HttpError(400, "Connect your Gmail account in Settings first.");
  const client = oauthClient("/api/gmail/callback");
  client.setCredentials({
    access_token: decrypt(account.accessTokenEnc),
    refresh_token: decrypt(account.refreshTokenEnc),
    expiry_date: account.expiresAt.getTime(),
  });
  client.on("tokens", (t) => {
    const data: Partial<GmailAccount> = {};
    if (t.access_token) data.accessTokenEnc = encrypt(t.access_token);
    if (t.refresh_token) data.refreshTokenEnc = encrypt(t.refresh_token);
    if (t.expiry_date) data.expiresAt = new Date(t.expiry_date);
    db.gmailAccount.update({ where: { id: account.id }, data }).catch((e) => log.error("gmail.token_persist_failed", { error: (e as Error).message }));
  });
  return { gmail: gmailApi({ version: "v1", auth: client }), account };
}

/* ---------------- MIME ---------------- */

function encodeHeader(v: string) {
  // RFC 2047 for non-ASCII subjects / names
  return /[^\x20-\x7e]/.test(v) ? `=?UTF-8?B?${Buffer.from(v).toString("base64")}?=` : v;
}

function wrap76(b64: string) {
  return b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

export interface OutgoingEmail {
  from: string;
  fromName?: string | null;
  to: string;
  subject: string;
  text: string;
  inReplyTo?: string | null;
  references?: string | null;
  attachment?: { filename: string; mimeType: string; data: Buffer } | null;
}

export function buildMime(m: OutgoingEmail): string {
  const boundary = `hr_${Math.random().toString(36).slice(2)}`;
  const headers = [
    `From: ${m.fromName ? `${encodeHeader(m.fromName)} <${m.from}>` : m.from}`,
    `To: ${m.to}`,
    `Subject: ${encodeHeader(m.subject)}`,
    "MIME-Version: 1.0",
  ];
  if (m.inReplyTo) headers.push(`In-Reply-To: ${m.inReplyTo}`);
  if (m.references) headers.push(`References: ${m.references}`);

  const textPart = [
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(Buffer.from(m.text, "utf8").toString("base64")),
  ].join("\r\n");

  if (!m.attachment) {
    return [...headers, textPart].join("\r\n");
  }
  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    textPart,
    `--${boundary}`,
    `Content-Type: ${m.attachment.mimeType}; name="${m.attachment.filename}"`,
    `Content-Disposition: attachment; filename="${m.attachment.filename}"`,
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(m.attachment.data.toString("base64")),
    `--${boundary}--`,
  ].join("\r\n");
}

const b64url = (s: string) => Buffer.from(s, "utf8").toString("base64url");

export async function sendGmail(userId: string, m: Omit<OutgoingEmail, "from">, threadId?: string | null) {
  const { gmail, account } = await gmailClientFor(userId);
  const raw = b64url(buildMime({ ...m, from: account.email }));
  const res = await gmail.users.messages.send({ userId: "me", requestBody: { raw, threadId: threadId ?? undefined } });
  const id = res.data.id!;
  // fetch the RFC Message-ID so follow-ups thread correctly in the recipient's client
  const meta = await gmail.users.messages.get({ userId: "me", id, format: "metadata", metadataHeaders: ["Message-ID"] });
  const rfcId = meta.data.payload?.headers?.find((h) => h.name?.toLowerCase() === "message-id")?.value ?? null;
  return { id, threadId: res.data.threadId!, rfcMessageId: rfcId, from: account.email };
}

export async function createGmailDraft(userId: string, m: Omit<OutgoingEmail, "from">, threadId?: string | null) {
  const { gmail, account } = await gmailClientFor(userId);
  const raw = b64url(buildMime({ ...m, from: account.email }));
  const res = await gmail.users.drafts.create({ userId: "me", requestBody: { message: { raw, threadId: threadId ?? undefined } } });
  return res.data.id!;
}

/* ---------------- Parsing ---------------- */

export function header(msg: gmail_v1.Schema$Message, name: string) {
  return msg.payload?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? "";
}

export function plainBody(part?: gmail_v1.Schema$MessagePart): string {
  if (!part) return "";
  if (part.mimeType === "text/plain" && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8");
  for (const p of part.parts ?? []) {
    const t = plainBody(p);
    if (t) return t;
  }
  if (part.mimeType === "text/html" && part.body?.data) {
    return Buffer.from(part.body.data, "base64url")
      .toString("utf8")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .trim();
  }
  return "";
}

/** Strip quoted history ("On Mon, X wrote:") so classifiers see only the new reply. */
export function stripQuoted(text: string) {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    if (/^On .+wrote:$/.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line)) break;
    if (line.startsWith(">")) continue;
    out.push(line);
  }
  return out.join("\n").trim();
}

export function addressOf(from: string) {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim().toLowerCase();
}
