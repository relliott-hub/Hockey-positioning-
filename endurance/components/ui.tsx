"use client";

import { useEffect, type ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white p-4 ${className}`}>{children}</div>;
}

type BtnKind = "primary" | "secondary" | "ghost" | "danger";
export function Button({
  children,
  onClick,
  kind = "primary",
  className = "",
  disabled,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: BtnKind;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const styles: Record<BtnKind, string> = {
    primary: "bg-accent text-white hover:brightness-110",
    secondary: "bg-white text-ink border border-line hover:bg-stone-50",
    ghost: "text-accent hover:bg-accent-soft",
    danger: "bg-white text-red-700 border border-red-200 hover:bg-red-50",
  };
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-12 rounded-xl px-4 py-3 text-base font-semibold transition disabled:opacity-40 ${styles[kind]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Chip({ active, onClick, children, className = "" }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium transition ${
        active ? "border-accent bg-accent text-white" : "border-line bg-white text-ink hover:border-accent"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "key" | "accent" | "warn" }) {
  const t = {
    neutral: "bg-stone-100 text-muted",
    key: "bg-ink text-white",
    accent: "bg-accent-soft text-accent",
    warn: "bg-amber-100 text-amber-900",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-bg p-5 pb-8 shadow-xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="min-h-11 min-w-11 rounded-full text-2xl text-muted" aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-muted">{children}</h2>;
}

export const SPORT_COLOR: Record<string, string> = {
  swim: "var(--swim)",
  bike: "var(--bike)",
  run: "var(--run)",
  brick: "var(--bike)",
  strength: "var(--strength)",
  mobility: "#9a9f9c",
  race: "var(--ink)",
};

export const SPORT_ICON: Record<string, string> = {
  swim: "🏊",
  bike: "🚴",
  run: "🏃",
  brick: "🚴🏃",
  strength: "🏋️",
  mobility: "🧘",
  race: "🏁",
};
