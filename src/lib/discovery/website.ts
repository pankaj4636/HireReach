import { promises as dns } from "dns";

/**
 * Polite crawler for a company's own public pages (contact / careers / about / jobs).
 * - Honors robots.txt Disallow rules for our user agent and "*".
 * - Fetches at most a handful of pages on the company's own domain.
 * - Only returns email addresses that literally appear on those pages, with the page URL as source.
 */
const UA = "HireReachBot/1.0 (+https://hirereach.app/bot)";
const CANDIDATE_PATHS = ["/", "/careers", "/jobs", "/contact", "/contact-us", "/about", "/about-us", "/team", "/join-us", "/work-with-us"];

async function fetchText(url: string, timeoutMs = 8000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,text/plain" },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("text")) return null;
    const text = await res.text();
    return text.slice(0, 2_000_000);
  } catch {
    return null;
  }
}

export function parseRobots(robots: string): string[] {
  const disallow: string[] = [];
  let applies = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const [k, ...rest] = line.split(":");
    const v = rest.join(":").trim();
    if (!k) continue;
    if (k.toLowerCase() === "user-agent") applies = v === "*" || v.toLowerCase().includes("hirereach");
    else if (applies && k.toLowerCase() === "disallow" && v) disallow.push(v);
  }
  return disallow;
}

const EMAIL_IN_TEXT = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const IGNORE = /\.(png|jpe?g|gif|svg|webp)$|^(example|test|your|name|email)@|sentry|wixpress|@example\./i;

export interface WebsiteContact {
  email: string;
  sourceUrl: string;
  isGeneric: boolean;
}

export async function crawlCompanySite(domain: string): Promise<{ emails: WebsiteContact[]; careersUrl: string | null; pagesChecked: string[] }> {
  const origin = `https://${domain}`;
  const robots = await fetchText(`${origin}/robots.txt`, 5000);
  const disallow = robots ? parseRobots(robots) : [];
  const allowed = (p: string) => !disallow.some((d) => d === "/" || p.startsWith(d));

  const found = new Map<string, WebsiteContact>();
  let careersUrl: string | null = null;
  const pagesChecked: string[] = [];

  for (const path of CANDIDATE_PATHS) {
    if (!allowed(path)) continue;
    const url = origin + path;
    const html = await fetchText(url);
    if (!html) continue;
    pagesChecked.push(url);

    if (!careersUrl) {
      const m = html.match(/href=["']([^"']*(careers|jobs)[^"']*)["']/i);
      if (m) {
        try {
          careersUrl = new URL(m[1], origin).toString();
        } catch {}
      } else if (/careers|jobs/.test(path)) careersUrl = url;
    }

    const decoded = html.replace(/&#64;|\[at\]|\(at\)/gi, "@").replace(/&#46;/g, ".");
    for (const raw of decoded.match(EMAIL_IN_TEXT) ?? []) {
      const email = raw.toLowerCase().replace(/^mailto:/, "");
      const host = email.split("@")[1];
      if (IGNORE.test(email)) continue;
      if (!(host === domain || host.endsWith(`.${domain}`))) continue; // only the company's own domain
      if (!found.has(email)) {
        found.set(email, {
          email,
          sourceUrl: url,
          isGeneric: /^(info|hello|contact|support|careers|jobs|hr|recruiting|talent|team|admin|press|sales|hiring)@/.test(email),
        });
      }
    }
  }
  return { emails: [...found.values()], careersUrl, pagesChecked };
}

/** Domain-level deliverability check. Does NOT prove a mailbox exists. */
export async function hasMx(domain: string): Promise<boolean> {
  try {
    const mx = await dns.resolveMx(domain);
    return mx.length > 0;
  } catch {
    return false;
  }
}
