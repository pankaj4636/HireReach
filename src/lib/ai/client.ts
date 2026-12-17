import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { env } from "../env";
import { HttpError } from "../api";

let client: Anthropic | null = null;

export function ai(): Anthropic {
  if (!env.anthropicConfigured) {
    throw new HttpError(503, "AI is not configured. Set ANTHROPIC_API_KEY on the server.");
  }
  client ??= new Anthropic();
  return client;
}

export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

type Effort = "low" | "medium" | "high";

/**
 * One structured-output call. Uses server-side refusal fallbacks so a policy decline
 * is retried on a fallback model inside the same request.
 */
export async function structured<S extends z.ZodType>(opts: {
  system: string;
  prompt: string;
  schema: S;
  effort?: Effort;
  maxTokens?: number;
  documents?: { base64: string; mediaType: "application/pdf" }[];
}): Promise<z.infer<S>> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const d of opts.documents ?? []) {
    content.push({ type: "document", source: { type: "base64", media_type: d.mediaType, data: d.base64 } });
  }
  content.push({ type: "text", text: opts.prompt });

  const res = await ai().beta.messages.parse({
    model: env.anthropicModel,
    max_tokens: opts.maxTokens ?? 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    system: opts.system,
    output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(opts.schema) },
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new HttpError(422, "The AI declined this request.");
  if (res.parsed_output == null) throw new HttpError(502, "The AI returned an unreadable response. Please retry.");
  return res.parsed_output as z.infer<S>;
}

export interface WebSource {
  url: string;
  title: string;
}

/**
 * Research with Anthropic's server-side web search. Returns the final text plus every
 * URL that actually appeared in search results, so callers can drop anything ungrounded.
 */
export async function webResearch(opts: {
  system: string;
  prompt: string;
  maxSearches?: number;
  effort?: Effort;
}): Promise<{ text: string; sources: WebSource[] }> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: opts.prompt }];
  const sources = new Map<string, WebSource>();
  let text = "";

  for (let turn = 0; turn < 4; turn++) {
    const stream = ai().beta.messages.stream({
      model: env.anthropicModel,
      max_tokens: 32000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: opts.system,
      output_config: { effort: opts.effort ?? "medium" },
      tools: [
        { type: "web_search_20260318", name: "web_search", max_uses: opts.maxSearches ?? 6 },
        { type: "web_fetch_20260318", name: "web_fetch", max_uses: 4 },
      ],
      messages,
    });
    const res = await stream.finalMessage();
    if (res.stop_reason === "refusal") throw new HttpError(422, "The AI declined this research request.");

    for (const block of res.content) {
      if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        for (const r of block.content) {
          if (r.type === "web_search_result") sources.set(r.url, { url: r.url, title: r.title });
        }
      } else if (block.type === "web_fetch_tool_result") {
        const c = block.content as { type?: string; url?: string };
        if (c?.type === "web_fetch_result" && c.url) sources.set(c.url, { url: c.url, title: c.url });
      } else if (block.type === "text") {
        text += block.text;
      }
    }
    if (res.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
  }
  return { text, sources: [...sources.values()] };
}

/** Pull the last ```json fenced block (or bare object) out of model text. */
export function extractJson(text: string): unknown {
  const fences = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)];
  const candidate = fences.length ? fences[fences.length - 1][1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    throw new HttpError(502, "Could not read the research results. Please retry.");
  }
}

/** True when `url` (or its host+path) is among sources actually returned by search. */
export function isGrounded(url: string | null | undefined, sources: WebSource[]): boolean {
  if (!url) return false;
  const norm = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/[/#?].*$/, "").toLowerCase();
  const exact = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").toLowerCase();
  return sources.some((s) => exact(s.url) === exact(url) || norm(s.url) === norm(url));
}
