/**
 * Database integration tests. They need a migrated Postgres in DATABASE_URL and are skipped
 * otherwise (CI provides one; locally: `npx prisma migrate deploy` first).
 * Every test works inside its own throwaway user, deleted afterwards.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { User } from "@prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);
process.env.ENCRYPTION_KEY ??= "0".repeat(64);
process.env.STORAGE_DRIVER = "db";
delete process.env.ANTHROPIC_API_KEY; // drafting must fail fast and be counted, never call out

describe.skipIf(!hasDb)("database", async () => {
  const { db } = await import("@/lib/db");
  const { rateLimit } = await import("@/lib/ratelimit");
  const { issueToken, consumeToken } = await import("@/lib/tokens");
  const { addDoNotContact, isDoNotContact, duplicateOutreachReason } = await import("@/lib/outreach/compliance");
  const { enqueueCampaignGeneration, runJobs, cancelJob } = await import("@/lib/jobs");
  const { putResumeFile, getResumeFile } = await import("@/lib/storage");
  const { healthReport, heartbeat } = await import("@/lib/health");

  let user: User;
  beforeAll(async () => {
    user = await db.user.create({ data: { email: `test-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, name: "Test User" } });
  });
  afterAll(async () => {
    if (user) await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  });

  it("rate limiter allows up to the limit then throws 429", async () => {
    const key = `test:${user.id}`;
    for (let i = 0; i < 3; i++) await rateLimit(key, 3, 60);
    await expect(rateLimit(key, 3, 60)).rejects.toMatchObject({ status: 429 });
    await db.rateLimit.deleteMany({ where: { key } });
  });

  it("auth tokens are single-use and kind-bound", async () => {
    const raw = await issueToken(user.id, "reset_password");
    expect(await consumeToken(raw, "verify_email")).toBeNull();
    expect(await consumeToken(raw, "reset_password")).toBe(user.id);
    expect(await consumeToken(raw, "reset_password")).toBeNull();
    expect(await consumeToken("not-a-token", "reset_password")).toBeNull();
  });

  it("issuing a new token invalidates the previous unused one", async () => {
    const first = await issueToken(user.id, "verify_email");
    const second = await issueToken(user.id, "verify_email");
    expect(await consumeToken(first, "verify_email")).toBeNull();
    expect(await consumeToken(second, "verify_email")).toBe(user.id);
  });

  it("do-not-contact blocks by address and by domain, and stops queued mail", async () => {
    const c = await db.contact.create({ data: { userId: user.id, fullName: "Ana Recruiter", email: "ana@blocked-co.test" } });
    const m = await db.emailMessage.create({ data: { userId: user.id, contactId: c.id, status: "APPROVED", subject: "Hi", bodyText: "Hello", toEmail: c.email } });
    await addDoNotContact(user.id, "blocked-co.test", "asked");
    expect(await isDoNotContact(user.id, "someone@blocked-co.test")).toMatch(/Domain/);
    expect(await isDoNotContact(user.id, "someone@other.test")).toBeNull();
    expect((await db.emailMessage.findUniqueOrThrow({ where: { id: m.id } })).status).toBe("CANCELLED");
    await expect(addDoNotContact(user.id, "gmail.com")).rejects.toThrow(/free-mail/);
  });

  it("duplicate guard refuses a second first-touch within 30 days", async () => {
    const c = await db.contact.create({ data: { userId: user.id, fullName: "Ben", email: "ben@dup.test" } });
    expect(await duplicateOutreachReason(user.id, c.id, null)).toBeNull();
    await db.emailMessage.create({ data: { userId: user.id, contactId: c.id, status: "SENT", sentAt: new Date(), subject: "Hi", bodyText: "x", toEmail: c.email } });
    expect(await duplicateOutreachReason(user.id, c.id, null)).toMatch(/Already emailed/);
  });

  it("generation jobs dedupe, are claimed once, count failures and can be cancelled", async () => {
    const campaign = await db.campaign.create({ data: { userId: user.id, name: "Bulk" } });
    for (let i = 0; i < 6; i++) {
      const c = await db.contact.create({ data: { userId: user.id, fullName: `P ${i}`, email: `p${i}@jobs.test` } });
      await db.campaignContact.create({ data: { campaignId: campaign.id, contactId: c.id } });
    }
    const job = await enqueueCampaignGeneration(user.id, campaign.id);
    expect((await enqueueCampaignGeneration(user.id, campaign.id)).id).toBe(job.id);
    expect(job.total).toBe(6);

    const [a, b] = await Promise.all([runJobs({ jobId: job.id }), runJobs({ jobId: job.id })]);
    expect(a.processed + b.processed).toBe(1);
    const done = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(done.status).toBe("DONE");
    expect(done.failed).toBe(6); // no AI key in tests: every draft fails, the job still completes
    expect(done.lastError).toMatch(/AI is not configured/);

    const again = await enqueueCampaignGeneration(user.id, campaign.id);
    await runJobs({ jobId: again.id, budgetMs: 1 }); // out of budget: yields back to the queue
    expect((await db.job.findUniqueOrThrow({ where: { id: again.id } })).status).toBe("QUEUED");
    await cancelJob(user.id, again.id);
    expect((await runJobs({ jobId: again.id })).processed).toBe(0);
  });

  it("stores and reads resume files in the database driver", async () => {
    const buf = Buffer.from("%PDF-1.4 test");
    const stored = await putResumeFile(user.id, buf, "application/pdf");
    expect(stored.storageKey).toBeNull();
    const r = await db.resume.create({ data: { userId: user.id, fileName: "cv.pdf", mimeType: "application/pdf", size: buf.length, ...stored, text: "x" } });
    expect((await getResumeFile(r)).equals(buf)).toBe(true);
  });

  it("health report sees the database and the scheduler heartbeat", async () => {
    await heartbeat("worker");
    const h = await healthReport();
    expect(h.database).toBe("ok");
    expect(h.scheduler).toBe("ok");
  });
});
