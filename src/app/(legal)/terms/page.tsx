import type { Metadata } from "next";
import Link from "next/link";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Terms of Service · HireReach" };

const UPDATED = "17 December 2026";

/* Operators: review with counsel for your jurisdiction before launch. */
export default function TermsPage() {
  const contact = env.supportEmail;
  return (
    <>
      <h1>Terms of Service</h1>
      <p className="text-muted">Last updated {UPDATED}</p>
      <p>
        These terms govern your use of HireReach, operated by {env.operatorName}. By creating an account you agree to them and to
        our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>What HireReach is for</h2>
      <p>
        HireReach helps individual job seekers contact recruiters and hiring managers about real job opportunities, one person at a
        time, from their own email account. It is not a bulk-marketing tool.
      </p>

      <h2>Your responsibilities</h2>
      <ul>
        <li>Only send messages that are honest, relevant to the recipient&apos;s professional role, and about your own job search.</li>
        <li>Review every AI-written draft before approving it. You are responsible for what is sent from your account, including any claims about your experience.</li>
        <li>Respect opt-outs. Do not contact people who asked not to be contacted, and do not remove people from the do-not-contact list to email them again.</li>
        <li>Comply with anti-spam and privacy laws that apply to you and your recipients (for example CAN-SPAM, CASL and the GDPR).</li>
        <li>Comply with Google&apos;s terms and Gmail sending limits. HireReach applies daily caps to help, but you remain responsible.</li>
        <li>Keep your login and API keys secure.</li>
      </ul>

      <h2>Things you must not do</h2>
      <ul>
        <li>Send spam, unsolicited bulk email, or anything unrelated to a genuine job search.</li>
        <li>Impersonate anyone or misrepresent who you are.</li>
        <li>Use the service to harass people, or to collect personal data for resale or unrelated purposes.</li>
        <li>Scrape websites or services in violation of their terms, or upload contact data you are not allowed to use.</li>
        <li>Try to bypass rate limits, security controls or the approval step, or disrupt the service.</li>
      </ul>
      <p>We may suspend or close accounts that break these rules, especially where recipients are harmed.</p>

      <h2>AI-generated content</h2>
      <p>
        Drafts, company research and resume parsing are produced with AI. HireReach is designed to use only information you provide
        or that comes from cited public sources, and it flags details it cannot ground, but AI can still be wrong. Check facts before
        sending.
      </p>

      <h2>Third-party services</h2>
      <p>
        Sending uses your Gmail account, and email discovery may use Hunter.io. Your use of those services is also subject to their
        terms. We are not responsible for their availability.
      </p>

      <h2>Your content</h2>
      <p>
        You own your resumes, contacts and messages. You give us permission to process them only to provide the service to you. You
        can export or delete your data at any time.
      </p>

      <h2>No guarantees</h2>
      <p>
        HireReach is provided &quot;as is&quot;. We do not guarantee replies, interviews, job offers, email deliverability, or that every
        contact detail is current. To the extent allowed by law, our liability is limited to the amount you paid for the service in the
        12 months before the claim.
      </p>

      <h2>Changes and termination</h2>
      <p>
        We may update these terms; we will notify you of material changes in the app. You can stop using HireReach and delete your
        account at any time from Settings.
      </p>

      <h2>Contact</h2>
      <p>{contact ? <>Questions: <a href={`mailto:${contact}`}>{contact}</a>.</> : "Questions: contact the operator of this HireReach deployment."}</p>
    </>
  );
}
