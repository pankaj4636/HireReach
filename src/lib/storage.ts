import { randomUUID } from "node:crypto";
import type { Resume } from "@prisma/client";

/**
 * File storage for uploaded resumes.
 *
 *  STORAGE_DRIVER=db (default)  bytes live in Postgres (Resume.data). Zero setup, fine for small deployments.
 *  STORAGE_DRIVER=s3            bytes live in any S3-compatible bucket: AWS S3, Cloudflare R2, MinIO, …
 *                               Resume.storageKey points at the object. Configure S3_BUCKET, S3_REGION,
 *                               S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and, for R2/MinIO, S3_ENDPOINT.
 *
 * Reads always honour whatever a row has, so switching drivers keeps old resumes readable.
 */

type S3Mod = typeof import("@aws-sdk/client-s3");
let s3: { mod: S3Mod; client: InstanceType<S3Mod["S3Client"]>; bucket: string } | null = null;

export function storageDriver(): "db" | "s3" {
  return process.env.STORAGE_DRIVER === "s3" ? "s3" : "db";
}

async function getS3() {
  if (s3) return s3;
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("STORAGE_DRIVER=s3 requires S3_BUCKET");
  const mod = await import("@aws-sdk/client-s3");
  const client = new mod.S3Client({
    region: process.env.S3_REGION ?? "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials:
      process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
        : undefined, // fall back to the default AWS credential chain (IAM role, env, …)
  });
  s3 = { mod, client, bucket };
  return s3;
}

/** Store a resume file. Returns the columns to write on the Resume row. */
export async function putResumeFile(userId: string, data: Buffer, mimeType: string): Promise<{ data: Uint8Array<ArrayBuffer> | null; storageKey: string | null }> {
  if (storageDriver() === "db") return { data: new Uint8Array(data), storageKey: null };
  const { mod, client, bucket } = await getS3();
  const ext = mimeType === "application/pdf" ? "pdf" : "docx";
  const key = `resumes/${userId}/${randomUUID()}.${ext}`;
  await client.send(new mod.PutObjectCommand({ Bucket: bucket, Key: key, Body: data, ContentType: mimeType }));
  return { data: null, storageKey: key };
}

export async function getResumeFile(r: Pick<Resume, "data" | "storageKey">): Promise<Buffer> {
  if (r.storageKey) {
    const { mod, client, bucket } = await getS3();
    const out = await client.send(new mod.GetObjectCommand({ Bucket: bucket, Key: r.storageKey }));
    if (!out.Body) throw new Error("Resume file is missing from storage");
    return Buffer.from(await out.Body.transformToByteArray());
  }
  if (!r.data) throw new Error("Resume file is missing");
  return Buffer.from(r.data);
}

/** Best effort: a leftover object is harmless, a failed account deletion is not. */
export async function deleteResumeFiles(rows: Pick<Resume, "storageKey">[]) {
  const keys = rows.map((r) => r.storageKey).filter((k): k is string => Boolean(k));
  if (!keys.length) return;
  try {
    const { mod, client, bucket } = await getS3();
    for (let i = 0; i < keys.length; i += 1000) {
      await client.send(
        new mod.DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true } }),
      );
    }
  } catch (e) {
    const { log } = await import("./log");
    log.warn("storage.delete_failed", { count: keys.length, error: (e as Error).message });
  }
}

export async function resumeAttachment(r: Pick<Resume, "fileName" | "mimeType" | "data" | "storageKey">) {
  return { filename: r.fileName, mimeType: r.mimeType, data: await getResumeFile(r) };
}
