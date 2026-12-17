import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import type { User } from "@prisma/client";
import { getCurrentUser } from "./auth";
import { log } from "./log";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json<T>(data: T, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

type Handler<C> = (ctx: { req: Request; user: User; params: C }) => Promise<Response | unknown>;

/** Wrap an authenticated route handler with uniform error handling. */
export function authed<C = Record<string, string>>(handler: Handler<C>) {
  return async (req: Request, routeCtx: { params: Promise<C> }) => {
    try {
      const user = await getCurrentUser();
      if (!user) return json({ error: "Unauthorized" }, 401);
      const params = (await routeCtx?.params) ?? ({} as C);
      const res = await handler({ req, user, params });
      return res instanceof Response ? res : json(res ?? { ok: true });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  if (err instanceof ZodError) return json({ error: err.issues[0]?.message ? `Invalid input: ${err.issues[0].message}` : "Invalid input", issues: err.issues }, 400);
  const code = (err as { code?: string })?.code;
  if (code === "P2002") return json({ error: "A record with these details already exists" }, 409);
  if (code === "P2025") return json({ error: "Not found" }, 404);
  log.error("request.unhandled", { error: err instanceof Error ? err.message : String(err), stack: err instanceof Error ? err.stack : undefined });
  const message = err instanceof Error ? err.message : "Internal error";
  return json({ error: message }, 500);
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
  return schema.parse(body);
}

export function notFound(what = "Resource"): never {
  throw new HttpError(404, `${what} not found`);
}
