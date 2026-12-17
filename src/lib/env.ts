/** Centralised, lazily-validated environment access. */
function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}`);
  return v;
}

export const env = {
  get appUrl() {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get encryptionKey() {
    return req("ENCRYPTION_KEY");
  },
  get googleClientId() {
    return process.env.GOOGLE_CLIENT_ID ?? "";
  },
  get googleClientSecret() {
    return process.env.GOOGLE_CLIENT_SECRET ?? "";
  },
  get anthropicConfigured() {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  },
  get anthropicModel() {
    return process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";
  },
  get hunterApiKey() {
    return process.env.HUNTER_API_KEY ?? "";
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
  /** Contact address shown on the privacy policy and terms pages. */
  get supportEmail() {
    return process.env.SUPPORT_EMAIL ?? "";
  },
  /** Legal entity / operator name shown on the legal pages. */
  get operatorName() {
    return process.env.OPERATOR_NAME ?? "the HireReach operator";
  },
  get googleConfigured() {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  },
};
