import { describe, expect, it } from "vitest";
import { groundingCheck } from "@/lib/ai/email";
import { heuristicClassify } from "@/lib/ai/inbox";
import { isGrounded, extractJson } from "@/lib/ai/client";
import { parseRobots } from "@/lib/discovery/website";
import { inWindow, nextInWindow, planSlots, dayKey } from "@/lib/outreach/schedule";
import { normalizeDomain, splitName } from "@/lib/utils";
import { buildMime, stripQuoted, addressOf } from "@/lib/google";
import { matchScore } from "@/lib/matching";
import { heuristicSkills } from "@/lib/files";

describe("grounding guardrail", () => {
  const src = "skills: React, Node.js\nprojects: built a chat app used by 300 students\nlinks: https://github.com/me";
  it("passes facts that exist in the inputs", () => {
    expect(groundingCheck("I built a chat app used by 300 students. See https://github.com/me", src)).toEqual([]);
  });
  it("flags invented numbers, links, emails and placeholders", () => {
    const w = groundingCheck("I improved latency by 45% — https://fake.dev, mail me at x@y.com. [Your Name]", src);
    expect(w.some((x) => x.includes("45"))).toBe(true);
    expect(w.some((x) => x.includes("fake.dev"))).toBe(true);
    expect(w.some((x) => x.includes("x@y.com"))).toBe(true);
    expect(w.some((x) => x.includes("placeholder"))).toBe(true);
  });
});

describe("web grounding", () => {
  const sources = [{ url: "https://www.acme.com/careers/", title: "Careers" }];
  it("matches urls with or without www/trailing slash", () => {
    expect(isGrounded("https://acme.com/careers", sources)).toBe(true);
    expect(isGrounded("https://evil.com/careers", sources)).toBe(false);
  });
  it("extracts the last json fence", () => {
    expect(extractJson('blah ```json\n{"a":1}\n``` then ```json\n{"a":2}\n```')).toEqual({ a: 2 });
  });
});

describe("reply heuristics", () => {
  it("detects bounces, OOO and opt-outs", () => {
    expect(heuristicClassify("Mail Delivery Subsystem <mailer-daemon@googlemail.com>", "Delivery Status Notification (Failure)", "")?.category).toBe("BOUNCE");
    expect(heuristicClassify("a@b.com", "Automatic reply: hello", "I am out of office until Monday")?.category).toBe("OUT_OF_OFFICE");
    expect(heuristicClassify("a@b.com", "Re: Internship", "Please remove me from your list")?.category).toBe("UNSUBSCRIBE");
    expect(heuristicClassify("a@b.com", "Re: Internship", "Sounds great, let's talk Tuesday")).toBeNull();
  });
});

describe("robots.txt", () => {
  it("collects disallow rules for * and our bot", () => {
    const r = parseRobots("User-agent: Googlebot\nDisallow: /g\n\nUser-agent: *\nDisallow: /private\nDisallow: /team # people\n");
    expect(r).toEqual(["/private", "/team"]);
  });
});

describe("send-window scheduling", () => {
  const w = { start: 9, end: 17, skipWeekends: true, timezone: "Asia/Kolkata" };
  it("knows when a time is inside the window", () => {
    expect(inWindow(new Date("2026-12-16T05:00:00Z"), w)).toBe(true); // Wed 10:30 IST
    expect(inWindow(new Date("2026-12-16T13:00:00Z"), w)).toBe(false); // Wed 18:30 IST
    expect(inWindow(new Date("2026-12-19T05:00:00Z"), w)).toBe(false); // Saturday
  });
  it("rolls forward to the next business morning", () => {
    const n = nextInWindow(new Date("2026-12-18T13:00:00Z"), w); // Fri 18:30 IST -> Mon 9:00 IST
    expect(n.toISOString()).toBe("2026-12-21T03:30:00.000Z");
  });
  it("respects the per-day cap", () => {
    const slots = planSlots(7, new Date("2026-12-16T03:30:00Z"), w, 3);
    const perDay: Record<string, number> = {};
    for (const s of slots) {
      expect(inWindow(s, w)).toBe(true);
      perDay[dayKey(s, w.timezone)] = (perDay[dayKey(s, w.timezone)] ?? 0) + 1;
    }
    expect(slots).toHaveLength(7);
    expect(Math.max(...Object.values(perDay))).toBeLessThanOrEqual(3);
  });
});

describe("utils", () => {
  it("normalises domains", () => {
    expect(normalizeDomain("https://www.Acme.com/careers")).toBe("acme.com");
    expect(normalizeDomain("acme.io")).toBe("acme.io");
    expect(normalizeDomain("nonsense")).toBeNull();
  });
  it("splits names", () => {
    expect(splitName("Ada  King Lovelace")).toEqual({ firstName: "Ada", lastName: "King Lovelace" });
  });
});

describe("email MIME", () => {
  it("builds a multipart message with attachment and threading headers", () => {
    const mime = buildMime({
      from: "me@gmail.com",
      fromName: "Prïya",
      to: "r@acme.com",
      subject: "Internship – hello",
      text: "Hi there",
      inReplyTo: "<abc@mail.gmail.com>",
      references: "<abc@mail.gmail.com>",
      attachment: { filename: "resume.pdf", mimeType: "application/pdf", data: Buffer.from("%PDF-1.4") },
    });
    expect(mime).toContain("multipart/mixed");
    expect(mime).toContain("In-Reply-To: <abc@mail.gmail.com>");
    expect(mime).toContain('filename="resume.pdf"');
    expect(mime).toMatch(/Subject: =\?UTF-8\?B\?/);
  });
  it("strips quoted history and parses addresses", () => {
    expect(stripQuoted("Thanks!\n\nOn Mon, Dec 1, 2026 at 9:00 AM Me <me@x.com> wrote:\n> old")).toBe("Thanks!");
    expect(addressOf('"Jane Doe" <Jane@Acme.com>')).toBe("jane@acme.com");
  });
});

describe("matching", () => {
  it("scores skill overlap", () => {
    const m = matchScore(["React", "Node.js", "Python", "C++"], "We use React and Node.js. Python is a plus.");
    expect(m.matched).toEqual(["React", "Node.js", "Python"]);
    expect(m.score).toBeGreaterThan(50);
  });
  it("extracts known skills from text", () => {
    expect(heuristicSkills("Built REST APIs in Node.js with PostgreSQL and Docker")).toEqual(expect.arrayContaining(["Node.js", "PostgreSQL", "Docker", "REST"]));
  });
});
