"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Bot, ExternalLink, MessageCircle } from "lucide-react";

const items = [
  { href: "/chat", label: "Chat", icon: MessageCircle },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "http://localhost:5173";
  return (
    <div className="mx-auto grid min-h-screen w-full max-w-7xl gap-3 px-3 py-3 md:grid-cols-[15rem_minmax(0,1fr)] md:px-5 md:py-5">
      <aside className="panel flex flex-col gap-4 px-3 py-3 md:sticky md:top-5 md:h-[calc(100vh-2.5rem)]">
        <div className="flex items-center gap-3 px-1">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-accent text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-accent/70">Personal Agent</p>
            <h1 className="text-base font-semibold">Boop</h1>
          </div>
        </div>
        <nav className="grid grid-cols-2 gap-2 md:grid-cols-1">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "flex items-center justify-center gap-2 rounded-2xl px-3 py-2 text-sm transition md:justify-start",
                  pathname === item.href
                    ? "bg-accent text-white"
                    : "bg-[#eee7dc] text-ink hover:bg-[#e1d7c8]",
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          <a
            href={dashboardUrl}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#eee7dc] px-3 py-2 text-sm text-ink transition hover:bg-[#e1d7c8] md:justify-start"
          >
            <ExternalLink className="h-4 w-4" />
            Open Dashboard
          </a>
        </nav>
        <p className="hidden rounded-2xl bg-white/60 p-3 text-xs leading-5 text-ink/60 md:block">
          Conversation stays here. Finance, reminders, tasks, tools, and settings live in the dashboard.
        </p>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
