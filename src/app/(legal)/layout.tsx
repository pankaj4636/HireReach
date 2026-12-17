import Link from "next/link";
import { Logo, ThemeToggle } from "@/components/shell";
import { LegalFooter } from "@/components/legal-footer";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex h-16 items-center justify-between border-b border-line px-6">
        <Link href="/"><Logo /></Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <article className="legal space-y-4 text-sm leading-relaxed text-fg/90 [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_a]:text-brand-600 [&_a:hover]:underline">
          {children}
        </article>
      </main>
      <LegalFooter />
    </div>
  );
}
