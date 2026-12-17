/** Timezone-aware send-window scheduling without external deps. */
export interface Window {
  start: number; // hour 0-23 inclusive
  end: number; // hour 0-24 exclusive
  skipWeekends: boolean;
  timezone: string;
}

function localParts(d: Date, tz: string) {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit" });
  const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
  return { hour: Number(parts.hour), weekday: parts.weekday as string, dayKey: `${parts.year}-${parts.month}-${parts.day}` };
}

export function inWindow(d: Date, w: Window) {
  const p = localParts(d, w.timezone);
  if (w.skipWeekends && (p.weekday === "Sat" || p.weekday === "Sun")) return false;
  return p.hour >= w.start && p.hour < w.end;
}

/** Earliest instant >= from that falls inside the window (5-minute resolution). */
export function nextInWindow(from: Date, w: Window): Date {
  const d = new Date(Math.ceil(from.getTime() / 300_000) * 300_000);
  for (let i = 0; i < 12 * 24 * 8; i++) {
    if (inWindow(d, w)) return d;
    d.setTime(d.getTime() + 300_000);
  }
  return from; // window misconfigured; send asap
}

export function dayKey(d: Date, tz: string) {
  return localParts(d, tz).dayKey;
}

/**
 * Spread `count` sends from `start`, honoring the window and a per-day cap,
 * with 4-11 minute human-like gaps between messages.
 */
export function planSlots(count: number, start: Date, w: Window, perDay: number, alreadyPerDay: Record<string, number> = {}): Date[] {
  const slots: Date[] = [];
  const perDayUsed = { ...alreadyPerDay };
  let cursor = nextInWindow(start, w);
  let guard = 0;
  while (slots.length < count && guard++ < 10_000) {
    cursor = nextInWindow(cursor, w);
    const key = dayKey(cursor, w.timezone);
    if ((perDayUsed[key] ?? 0) >= perDay) {
      // jump to next day start
      cursor = new Date(cursor.getTime() + 6 * 3600_000);
      continue;
    }
    slots.push(new Date(cursor));
    perDayUsed[key] = (perDayUsed[key] ?? 0) + 1;
    cursor = new Date(cursor.getTime() + (4 + Math.floor(Math.random() * 8)) * 60_000);
  }
  return slots;
}

export function addBusinessAwareDays(from: Date, days: number, w: Window): Date {
  return nextInWindow(new Date(from.getTime() + days * 86400_000), w);
}
