"use client";
import { toast } from "sonner";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Typed JSON fetch for client components. Shows a toast on error unless `silent`. */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData; silent?: boolean } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? (opts.body || opts.form ? "POST" : "GET"),
    headers: opts.form ? undefined : { "Content-Type": "application/json" },
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: string }).error ?? `Request failed (${res.status})`;
    if (!opts.silent) toast.error(msg);
    throw new ApiError(res.status, msg);
  }
  return data as T;
}
