/**
 * Minimal structured logger: one JSON object per line in production (easy to ship to
 * any log drain), readable output in development. Never pass secrets or email bodies.
 */
type Level = "debug" | "info" | "warn" | "error";
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const min = ORDER[(process.env.LOG_LEVEL as Level) ?? "info"] ?? ORDER.info;
const pretty = process.env.NODE_ENV !== "production" && process.env.LOG_FORMAT !== "json";

function emit(level: Level, msg: string, fields: Record<string, unknown> = {}) {
  if (ORDER[level] < min) return;
  const out = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  if (pretty) {
    const extra = Object.keys(fields).length ? " " + JSON.stringify(fields) : "";
    out(`${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${msg}${extra}`);
  } else {
    out(JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields }));
  }
}

export const log = {
  debug: (msg: string, fields?: Record<string, unknown>) => emit("debug", msg, fields),
  info: (msg: string, fields?: Record<string, unknown>) => emit("info", msg, fields),
  warn: (msg: string, fields?: Record<string, unknown>) => emit("warn", msg, fields),
  error: (msg: string, fields?: Record<string, unknown>) => emit("error", msg, fields),
};
