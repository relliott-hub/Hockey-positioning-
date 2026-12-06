"use client";

import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { PRINCIPLES } from "@/lib/content/science";

const STRENGTH = {
  strong: { label: "Strong evidence", tone: "accent" as const },
  moderate: { label: "Good evidence", tone: "neutral" as const },
  convention: { label: "Coaching convention", tone: "warn" as const },
};

export default function Science() {
  return (
    <div className="space-y-4">
      <Link href="/plan" className="inline-block min-h-11 py-2 text-accent">
        ← Back
      </Link>
      <h1 className="text-2xl font-bold">The science behind your plan</h1>
      <p className="text-muted">
        Every rule in your plan comes from established coaching research or widely used coaching practice. Where something is convention rather than settled science, we say so.
      </p>
      {PRINCIPLES.map((p) => (
        <Card key={p.name} className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-bold">{p.name}</h2>
            <Badge tone={STRENGTH[p.strength].tone}>{STRENGTH[p.strength].label}</Badge>
          </div>
          <p className="text-[15px]">{p.plain}</p>
          <p className="text-sm">
            <span className="font-semibold">In your plan: </span>
            {p.inThisApp}
          </p>
          <details className="text-sm text-muted">
            <summary className="cursor-pointer font-medium text-accent">Sources</summary>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {p.sources.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>
        </Card>
      ))}
      <p className="text-xs text-muted">
        This app gives general training guidance, not medical advice. If you have a health condition, are returning from injury, or feel chest pain, dizziness or unusual breathlessness, check with a doctor.
      </p>
    </div>
  );
}
