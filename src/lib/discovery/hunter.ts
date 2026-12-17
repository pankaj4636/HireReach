import type { EmailStatus, User } from "@prisma/client";
import { decrypt } from "../crypto";
import { env } from "../env";
import { HttpError } from "../api";

/**
 * Hunter.io is used as the licensed source of publicly-sourced business emails.
 * Every result keeps Hunter's own source URLs and confidence score so the UI can show provenance.
 * Docs: https://hunter.io/api-documentation/v2
 */
const BASE = "https://api.hunter.io/v2";

export function hunterKeyFor(user: Pick<User, "hunterApiKeyEnc">): string | null {
  if (user.hunterApiKeyEnc) return decrypt(user.hunterApiKeyEnc);
  return env.hunterApiKey || null;
}

async function call<T>(key: string, path: string, params: Record<string, string | number | undefined>, init?: RequestInit): Promise<T> {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  const res = await fetch(url, { ...init, headers: { "X-API-KEY": key, "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = (await res.json().catch(() => ({}))) as { data?: T; errors?: { details?: string }[] };
  if (!res.ok) {
    const msg = body.errors?.[0]?.details ?? `Hunter API error (${res.status})`;
    throw new HttpError(res.status === 401 ? 400 : res.status === 429 ? 429 : 502, msg);
  }
  return body.data as T;
}

export interface HunterEmail {
  value: string;
  type: "personal" | "generic";
  confidence: number;
  first_name: string | null;
  last_name: string | null;
  position: string | null;
  seniority: string | null;
  department: string | null;
  linkedin: string | null;
  verification?: { status: string | null; date: string | null } | null;
  sources: { uri: string; domain: string }[];
}

export interface DomainSearchResult {
  domain: string;
  organization: string | null;
  description: string | null;
  industry: string | null;
  headcount: string | null;
  country: string | null;
  city: string | null;
  linkedin: string | null;
  emails: HunterEmail[];
}

export function domainSearch(key: string, domain: string, opts: { department?: string; seniority?: string; limit?: number; type?: string } = {}) {
  return call<DomainSearchResult>(key, "/domain-search", {
    domain,
    department: opts.department,
    seniority: opts.seniority,
    type: opts.type,
    limit: opts.limit ?? 25,
  });
}

export interface EmailFinderResult {
  email: string | null;
  score: number | null;
  position: string | null;
  linkedin_url: string | null;
  verification?: { status: string | null } | null;
  sources: { uri: string }[];
}

export function emailFinder(key: string, domain: string, firstName: string, lastName: string) {
  return call<EmailFinderResult>(key, "/email-finder", { domain, first_name: firstName, last_name: lastName });
}

export interface VerifierResult {
  status: "valid" | "invalid" | "accept_all" | "webmail" | "disposable" | "unknown";
  result?: string;
  score: number;
  mx_records: boolean;
  smtp_check: boolean;
  sources?: { uri: string }[];
}

export function emailVerifier(key: string, email: string) {
  return call<VerifierResult>(key, "/email-verifier", { email });
}

export function mapHunterStatus(s?: string | null): EmailStatus {
  switch (s) {
    case "valid":
      return "VALID";
    case "invalid":
      return "INVALID";
    case "accept_all":
      return "ACCEPT_ALL";
    case "webmail":
    case "disposable":
      return "RISKY";
    case "unknown":
      return "UNKNOWN";
    default:
      return "UNVERIFIED";
  }
}

export interface DiscoverCompany {
  domain: string;
  organization: string;
}

/** Hunter Discover: find companies by natural-language query (industry, location, size...). */
export async function discoverCompanies(key: string, query: string) {
  const res = await call<DiscoverCompany[]>(key, "/discover", {}, { method: "POST", body: JSON.stringify({ query }) });
  return Array.isArray(res) ? res : [];
}

export const RECRUITING_TITLE_RE = /recruit|talent|hiring|hr\b|human resources|people (ops|partner)|campus|university|sourcer|staffing|engineering manager|head of engineering|cto|founder/i;
