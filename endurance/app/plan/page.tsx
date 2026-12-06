"use client";

import Link from "next/link";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { fmtShort, mondayOf, prettyDate } from "@/lib/engine/dates";
import { RACE_LABEL } from "@/lib/engine/raceConfig";
import { sessionsInWeek } from "@/lib/engine/stats";
import type { Phase } from "@/lib/engine/types";
import { useStore } from "@/lib/store";

const PHASES: { phase: Phase; name: string; what: string }[] = [
  { phase: "base", name: "Base", what: "Mostly easy aerobic work, strides, and strength. Builds the engine and the durability everything else sits on." },
  { phase: "build", name: "Build", what: "Threshold work and longer long sessions. Triathletes add bricks. Volume keeps climbing gently, with easier weeks built in." },
  { phase: "peak", name: "Peak", what: "Your biggest, most race-like weeks: race-pace efforts, longest long sessions, open water if it's part of your race." },
  { phase: "taper", name: "Taper", what: "Volume drops by roughly half, intensity stays. You arrive fresh without losing fitness." },
  { phase: "race", name: "Race week", what: "Short, sharp sessions and plenty of rest." },
  { phase: "recovery", name: "Recovery", what: "Easy movement only. Your body rebuilds for whatever comes next." },
];

export default function PlanView() {
  const { data, today } = useStore();
  const plan = data.plan!;
  const p = data.profile!;
  const thisMonday = mondayOf(today);
  const weekTotals = plan.weeks.map((w) =>
    sessionsInWeek(plan, w.start)
      .filter((s) => s.status !== "removed" && s.sport !== "race" && !s.extra)
      .reduce((a, s) => a + s.durationMin, 0),
  );
  const max = Math.max(...weekTotals, 60);
  const f = plan.feasibility;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold">Your season</h1>
        <p className="text-muted">
          {RACE_LABEL[p.race.type]} · {prettyDate(plan.raceDate)} · {p.race.goal === "finish" ? "finish strong" : `time goal${p.race.goalTime ? ` ${p.race.goalTime}` : ""}`}
        </p>
      </header>

      {f.verdict !== "good" && (
        <Card className={f.verdict === "tight" ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50"}>
          <p className="font-bold">{f.verdict === "tight" ? "Doable, but tight" : "Honest check: this goal is a stretch for your week"}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {[...f.reasons, ...f.alternatives].map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Card>
      )}

      <section>
        <SectionTitle>Week by week</SectionTitle>
        <Card className="p-3">
          <ul className="space-y-1">
            {plan.weeks.map((w, i) => {
              const current = w.start === thisMonday;
              const past = w.start < thisMonday;
              return (
                <li key={w.start} className={`flex items-center gap-2 rounded-lg px-1 py-0.5 text-xs ${current ? "bg-accent-soft" : ""}`} aria-current={current ? "true" : undefined}>
                  <span className={`w-14 shrink-0 ${past ? "text-muted" : ""}`}>{prettyDate(w.start).slice(4)}</span>
                  <span className="w-16 shrink-0 capitalize text-muted">{w.phase}</span>
                  <span className="relative h-3 flex-1">
                    <span
                      className={`absolute inset-y-0 left-0 rounded-r-[4px] ${w.isCutback || w.phase === "taper" || w.phase === "recovery" ? "bg-accent/45" : "bg-accent"} ${past ? "opacity-40" : ""}`}
                      style={{ width: `${(weekTotals[i] / max) * 100}%` }}
                    />
                  </span>
                  <span className="w-12 shrink-0 whitespace-nowrap text-right tabular-nums">{fmtShort(weekTotals[i])}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">Lighter bars are easier weeks: cutbacks every 3-4 weeks, then the taper. Planned time per week, strength included.</p>
        </Card>
      </section>

      <section>
        <SectionTitle>How the season works</SectionTitle>
        <div className="space-y-2">
          {PHASES.filter((ph) => plan.weeks.some((w) => w.phase === ph.phase)).map((ph) => {
            const n = plan.weeks.filter((w) => w.phase === ph.phase).length;
            return (
              <Card key={ph.phase} className="p-3">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">{ph.name}</p>
                  <Badge>
                    {n} week{n > 1 ? "s" : ""}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted">{ph.what}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <Link href="/science" className="block rounded-2xl border border-line bg-white p-4 hover:border-accent">
        <p className="font-semibold">The science behind your plan →</p>
        <p className="text-sm text-muted">The principles we use, how strong the evidence is, and the sources.</p>
      </Link>
      <Link href="/settings" className="block rounded-2xl border border-line bg-white p-4 hover:border-accent">
        <p className="font-semibold">Change my schedule or race →</p>
        <p className="text-sm text-muted">New work hours, been away, different goal. The plan rebuilds from today and keeps your history.</p>
      </Link>
    </div>
  );
}
