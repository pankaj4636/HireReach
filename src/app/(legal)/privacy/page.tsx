import type { Metadata } from "next";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacy Policy · HireReach" };

const UPDATED = "17 December 2026";

/*
 * Operators: this is a sensible starting point that matches how the code behaves.
 * Have it reviewed for your jurisdiction before launch, and keep it in sync with the code.
 */
export default function PrivacyPage() {
  const contact = env.supportEmail;
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="text-muted">Last updated {UPDATED}</p>
      <p>
        HireReach helps you find recruiters and hiring managers, research companies and send personalised outreach from your own
        Gmail account. This policy explains what data the service, operated by {env.operatorName}, handles and why.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account data:</strong> your name, email address, password hash (never the password itself) or your Google account ID if you sign in with Google, and your time zone.</li>
        <li><strong>Profile and resume:</strong> resumes you upload and the profile we extract from them (skills, experience, education, links).</li>
        <li><strong>Contacts and companies:</strong> recruiter and company records you add, import or discover, including where each email address came from and its verification status.</li>
        <li><strong>Outreach data:</strong> campaigns, drafts, sent emails, follow-ups and replies to those emails, plus your do-not-contact list.</li>
        <li><strong>Technical data:</strong> session cookies needed to keep you signed in, and IP addresses used briefly for rate limiting and abuse prevention.</li>
      </ul>

      <h2>Gmail and Google user data</h2>
      <p>If you connect Gmail, HireReach requests these permissions:</p>
      <ul>
        <li><code>gmail.send</code> to send emails you have approved.</li>
        <li><code>gmail.compose</code> to create drafts in your mailbox when you choose to.</li>
        <li><code>gmail.readonly</code> to detect replies and bounces in threads that HireReach started, so follow-ups stop when someone answers.</li>
      </ul>
      <p>
        We only read messages in threads created by HireReach outreach. We do not read, index or store the rest of your mailbox.
        OAuth tokens are encrypted at rest (AES-256-GCM). You can disconnect Gmail in Settings at any time, and you can also revoke
        access from your Google Account.
      </p>
      <p>
        HireReach&apos;s use and transfer of information received from Google APIs to any other app will adhere to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
        including the Limited Use requirements. Specifically, Google user data is used only to provide the features you see in
        HireReach; it is not sold, not used for advertising, not used to train generalised AI or machine-learning models, and is
        not read by humans except with your explicit consent, for security purposes, or where required by law.
      </p>

      <h2>How we use your data</h2>
      <ul>
        <li>To run the features you use: discovery, research, drafting, sending, follow-ups, inbox and analytics.</li>
        <li>To keep the service secure: authentication, rate limiting, preventing abuse and spam.</li>
        <li>To email you about your account (verification and password reset). We do not send marketing email.</li>
      </ul>
      <p>Emails are only ever sent after you approve them (or after you explicitly turn on automatic follow-ups for a campaign).</p>

      <h2>Service providers</h2>
      <ul>
        <li><strong>Anthropic (Claude):</strong> resume text, your profile, public company information and contact names/titles are sent to generate research and draft emails. Anthropic does not use API data to train its models by default.</li>
        <li><strong>Hunter.io:</strong> company domains and names are sent to find and verify public business email addresses, if email discovery is enabled.</li>
        <li><strong>Google:</strong> Gmail sending and reply detection, and Google sign-in.</li>
        <li><strong>Hosting, database and email delivery providers</strong> chosen by the operator, under confidentiality obligations.</li>
      </ul>

      <h2>Contact data about third parties</h2>
      <p>
        HireReach only works with professional contact information from legitimate sources: company websites, data providers that
        publish business contact data, and contacts you add yourself. Every email address shows its source and verification status.
        HireReach never guesses or fabricates email addresses and does not scrape LinkedIn. Anyone who replies asking not to be
        contacted is added to the do-not-contact list automatically. If you are a recruiter and want your details removed, contact us
        {contact ? <> at <a href={`mailto:${contact}`}>{contact}</a></> : null}.
      </p>

      <h2>Retention and deletion</h2>
      <ul>
        <li>Your data is kept while your account is active.</li>
        <li>Deleting your account in Settings permanently deletes your profile, resumes, contacts, campaigns, messages and Gmail tokens.</li>
        <li>Expired sessions, password-reset links and rate-limit counters are short-lived and removed automatically.</li>
      </ul>

      <h2>Security</h2>
      <p>
        Passwords are hashed with bcrypt, session tokens and API keys are stored only as hashes, and third-party credentials are
        encrypted at rest. Access is over HTTPS.
      </p>

      <h2>Your rights</h2>
      <p>
        Depending on where you live (for example under the GDPR or CCPA), you can ask to access, correct, export or delete your data,
        or object to processing. Most of this can be done directly in the app; otherwise contact us.
      </p>

      <h2>Contact</h2>
      <p>{contact ? <>Questions about privacy: <a href={`mailto:${contact}`}>{contact}</a>.</> : "Questions about privacy: contact the operator of this HireReach deployment."}</p>
    </>
  );
}
