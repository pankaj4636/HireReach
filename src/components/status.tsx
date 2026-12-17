import { Badge, type BadgeTone } from "./ui";
import { titleCase } from "@/lib/utils";

const CONTACT: Record<string, BadgeTone> = {
  NEW: "gray", QUEUED: "blue", CONTACTED: "blue", REPLIED: "purple", INTERESTED: "green", INTERVIEW: "green", REFERRAL: "green", REJECTED: "red", DO_NOT_CONTACT: "red",
};
const EMAIL: Record<string, BadgeTone> = { VALID: "green", ACCEPT_ALL: "yellow", RISKY: "yellow", INVALID: "red", UNKNOWN: "gray", UNVERIFIED: "gray" };
const MSG: Record<string, BadgeTone> = {
  DRAFT: "gray", PENDING_APPROVAL: "yellow", APPROVED: "blue", SCHEDULED: "blue", SENDING: "blue", SENT: "green", FAILED: "red", RECEIVED: "purple", CANCELLED: "gray",
};
const CC: Record<string, BadgeTone> = {
  PENDING: "gray", DRAFTED: "yellow", APPROVED: "blue", SCHEDULED: "blue", SENT: "green", REPLIED: "purple", BOUNCED: "red", STOPPED: "gray", SKIPPED: "gray", FAILED: "red",
};
const CAMPAIGN: Record<string, BadgeTone> = { DRAFT: "gray", ACTIVE: "green", PAUSED: "yellow", COMPLETED: "blue", CANCELLED: "red" };
export const CATEGORY: Record<string, BadgeTone> = {
  INTERESTED: "green", INTERVIEW: "green", REFERRAL: "green", NEEDS_INFO: "yellow", REJECTED: "red", OUT_OF_OFFICE: "gray", UNSUBSCRIBE: "red", BOUNCE: "red", OTHER: "gray",
};
const SOURCE: Record<string, BadgeTone> = { MANUAL: "gray", CSV: "gray", HUNTER: "blue", WEBSITE: "purple", AI_RESEARCH: "purple", EXTENSION: "blue" };

const LABELS: Record<string, string> = {
  PENDING_APPROVAL: "Needs review", ACCEPT_ALL: "Accept-all", DO_NOT_CONTACT: "Do not contact", NEEDS_INFO: "Needs info", OUT_OF_OFFICE: "Out of office",
  AI_RESEARCH: "AI research", HUNTER: "Hunter.io", WEBSITE: "Company site", VALID: "Verified",
};

function make(map: Record<string, BadgeTone>) {
  return function S({ value }: { value?: string | null }) {
    if (!value) return null;
    return <Badge tone={map[value] ?? "gray"}>{LABELS[value] ?? titleCase(value)}</Badge>;
  };
}
export const ContactStatusBadge = make(CONTACT);
export const EmailStatusBadge = make(EMAIL);
export const MessageStatusBadge = make(MSG);
export const CampaignContactBadge = make(CC);
export const CampaignStatusBadge = make(CAMPAIGN);
export const CategoryBadge = make(CATEGORY);
export const SourceBadge = make(SOURCE);
