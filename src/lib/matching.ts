/** Transparent skill-overlap scoring between a candidate profile and a job/company text. */
export function matchScore(skills: string[], text: string | null | undefined): { score: number; matched: string[] } {
  if (!text || skills.length === 0) return { score: 0, matched: [] };
  const t = text.toLowerCase();
  const matched = skills.filter((s) => {
    const esc = s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(t);
  });
  // saturating score: 5+ relevant skills ~ strong match
  const score = Math.round(100 * (1 - Math.exp(-matched.length / 3)));
  return { score, matched };
}
