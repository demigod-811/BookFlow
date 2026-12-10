import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { DoorOpen } from "lucide-react";
import { UserMenu } from "@/components/user-menu";
import { WebMcpProvider } from "@/components/webmcp-provider";
import { getCurrentUser } from "@/lib/session";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "BookFlow – book a room", template: "%s · BookFlow" },
  description: "Find and book shared rooms on campus, by form, by chat, or through a browser agent using WebMCP.",
};

const links = [
  { href: "/", label: "Find a slot" },
  { href: "/rooms", label: "Rooms" },
  { href: "/reservations", label: "My reservations" },
  { href: "/admin", label: "Admin" },
];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:shadow"
        >
          Skip to content
        </a>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-600 text-white">
                <DoorOpen size={18} aria-hidden />
              </span>
              BookFlow
            </Link>
            <nav aria-label="Main">
              <ul className="flex flex-wrap gap-1 text-sm">
                {links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="rounded-md px-3 py-2 text-slate-700 hover:bg-slate-100">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <UserMenu user={user ? { name: user.name, email: user.email } : null} />
          </div>
        </header>

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500">
            <span>BookFlow · open 8:00 AM – 8:00 PM · bookings up to 14 days ahead</span>
            <WebMcpProvider />
          </div>
        </footer>
      </body>
    </html>
  );
}
