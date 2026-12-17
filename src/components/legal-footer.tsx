import Link from "next/link";

export function LegalFooter({ className = "" }: { className?: string }) {
  return (
    <footer className={`mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-8 text-xs text-muted ${className}`}>
      <span>© {new Date().getFullYear()} HireReach</span>
      <nav className="flex gap-4">
        <Link href="/privacy" className="hover:text-fg">Privacy</Link>
        <Link href="/terms" className="hover:text-fg">Terms</Link>
      </nav>
    </footer>
  );
}
