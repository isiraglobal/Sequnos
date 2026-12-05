import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sequnos — LinkedIn Daily Operator",
  description: "Local-first headed LinkedIn networking, work monitoring, and adaptive posting assistant.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
        <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-900/80 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
            <Link href="/" className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-sm font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                S
              </div>
              <div>
                <span className="text-base font-semibold tracking-tight text-white">Sequnos</span>
                <span className="ml-2 rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-400">
                  Headed • NIM
                </span>
              </div>
            </Link>
            <nav className="flex flex-wrap items-center gap-5 text-sm text-zinc-400">
              <Link href="/" className="hover:text-white transition-colors">
                Command Center
              </Link>
              <Link href="/projects" className="hover:text-white transition-colors">
                Projects &amp; Learning
              </Link>
              <Link href="/niches" className="hover:text-white transition-colors">
                Niches
              </Link>
              <Link href="/analytics" className="hover:text-white transition-colors">
                Analytics
              </Link>
              <Link href="/settings" className="hover:text-white transition-colors">
                Settings
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-6">{children}</main>
      </body>
    </html>
  );
}
