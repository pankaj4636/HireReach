import Link from "next/link";
import { Logo, ThemeToggle } from "@/components/shell";
import { LegalFooter } from "@/components/legal-footer";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(59,99,246,0.15),transparent_60%)]" />
      <header className="relative flex h-16 items-center justify-between px-6">
        <Link href="/">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-center justify-center px-4 pb-8">{children}</main>
      <LegalFooter className="relative" />
    </div>
  );
}
