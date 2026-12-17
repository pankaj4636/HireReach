import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { HttpError } from "./api";

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
export const RESUME_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};

export async function extractResumeText(buf: Buffer, mimeType: string): Promise<string> {
  if (mimeType === "application/pdf") {
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: true });
    return (Array.isArray(text) ? text.join("\n") : text).trim();
  }
  if (RESUME_TYPES[mimeType] === "docx") {
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return value.trim();
  }
  throw new HttpError(400, "Only PDF and DOCX resumes are supported.");
}

/** Keyword fallback used when AI is not configured. */
const KNOWN_SKILLS = [
  "JavaScript","TypeScript","Python","Java","C++","C#","Go","Rust","Kotlin","Swift","Ruby","PHP","SQL","R","Scala","Dart",
  "React","Next.js","Vue","Angular","Svelte","Node.js","Express","Django","Flask","FastAPI","Spring","Rails",".NET","Flutter","React Native",
  "PostgreSQL","MySQL","MongoDB","Redis","GraphQL","REST","Docker","Kubernetes","AWS","GCP","Azure","Terraform","Linux","Git","CI/CD",
  "Machine Learning","Deep Learning","PyTorch","TensorFlow","scikit-learn","Pandas","NumPy","NLP","Computer Vision","LLM","Data Analysis",
  "Tableau","Power BI","Excel","Figma","HTML","CSS","Tailwind","Firebase","Spark","Hadoop","Kafka","Microservices","System Design",
];

export function heuristicSkills(text: string): string[] {
  const t = text.toLowerCase();
  return KNOWN_SKILLS.filter((s) => {
    const esc = s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(t);
  });
}

export function heuristicName(text: string): string | null {
  const first = text.split(/\n/).map((l) => l.trim()).find((l) => l.length > 2 && l.length < 50 && /^[A-Za-z .'-]+$/.test(l));
  return first ?? null;
}
