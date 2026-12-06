"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useStore } from "@/lib/store";

const NAV = [
  { href: "/today", label: "Today", icon: "☀️" },
  { href: "/week", label: "Week", icon: "📅" },
  { href: "/plan", label: "Plan", icon: "🗺️" },
  { href: "/progress", label: "Progress", icon: "📈" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, data, toast, setToast } = useStore();
  const path = usePathname();
  const router = useRouter();
  const open = path === "/onboarding" || path === "/science";

  useEffect(() => {
    if (ready && !data.profile && !open) router.replace("/onboarding");
  }, [ready, data.profile, open, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast, setToast]);

  if (!ready || (!data.profile && !open)) {
    return <div className="flex min-h-screen items-center justify-center text-muted">Loading…</div>;
  }

  const showNav = !!data.profile && path !== "/onboarding";
  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col">
      <main className={`flex-1 px-4 pt-5 ${showNav ? "pb-28" : "pb-10"}`}>{children}</main>
      {toast && (
        <div className="fixed inset-x-0 bottom-24 z-40 mx-auto w-[calc(100%-2rem)] max-w-md" role="status" aria-live="polite">
          <button
            onClick={() => setToast(null)}
            className="w-full rounded-2xl bg-ink px-4 py-3 text-left text-sm text-white shadow-lg"
          >
            {toast}
          </button>
        </div>
      )}
      {showNav && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur" aria-label="Main">
          <ul className="mx-auto flex max-w-lg">
            {NAV.map((n) => {
              const active = path.startsWith(n.href);
              return (
                <li key={n.href} className="flex-1">
                  <Link
                    href={n.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium ${active ? "text-accent" : "text-muted"}`}
                  >
                    <span aria-hidden className="text-lg">{n.icon}</span>
                    {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
