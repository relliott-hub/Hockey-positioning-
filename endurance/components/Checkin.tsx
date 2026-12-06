"use client";

import { useState } from "react";
import { adviseFromCheckin } from "@/lib/engine/readiness";
import { makeEasy, shortenSession, todayWentSideways } from "@/lib/engine/reschedule";
import type { Checkin as CheckinT, Session } from "@/lib/engine/types";
import { useStore } from "@/lib/store";
import { Button, Card, Chip } from "./ui";

const SCALES: { key: "sleep" | "energy" | "soreness"; label: string; low: string; high: string }[] = [
  { key: "sleep", label: "Sleep", low: "Rough", high: "Great" },
  { key: "energy", label: "Energy", low: "Drained", high: "Buzzing" },
  { key: "soreness", label: "Legs / soreness", low: "Fresh", high: "Very sore" },
];

export function CheckinCard({ todaySessions }: { todaySessions: Session[] }) {
  const { data, today, saveCheckin, setPlan, apply } = useStore();
  const existing = data.checkins[today];
  const [c, setC] = useState<CheckinT>(existing ?? { date: today, sleep: 3, energy: 3, soreness: 2, sick: "no" });
  const [editing, setEditing] = useState(false);

  if (!editing && existing) {
    const advice = adviseFromCheckin(existing, todaySessions);
    const open = todaySessions.filter((s) => s.status === "planned" && s.sport !== "mobility");
    const main = open.find((s) => s.hardMin > 0) ?? open[0];
    const tone = { green: "border-emerald-200 bg-emerald-50", amber: "border-amber-200 bg-amber-50", red: "border-orange-200 bg-orange-50", sick: "border-red-200 bg-red-50" }[advice.level];
    return (
      <Card className={tone}>
        <p className="font-bold">{advice.headline}</p>
        <p className="mt-1 text-sm">{advice.detail}</p>
        {main && advice.action === "make_easy" && (
          <Button kind="secondary" className="mt-3 w-full" onClick={() => apply(makeEasy(data.plan!, main.id))}>
            Make today's session easy
          </Button>
        )}
        {main && advice.action === "shorten" && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              kind="secondary"
              onClick={() => {
                let r = makeEasy(data.plan!, main.id);
                if (main.durationMin > 30) r = shortenSession(r.plan, data.profile!, main.id, 30);
                setPlan(r.plan, "Easy 30 minutes it is. Showing up counts.");
              }}
            >
              Easy 30 min
            </Button>
            <Button kind="secondary" onClick={() => apply(todayWentSideways(data.plan!, data.profile!, today))}>
              Rest today
            </Button>
          </div>
        )}
        {main && advice.action === "rest" && (
          <Button kind="secondary" className="mt-3 w-full" onClick={() => apply(todayWentSideways(data.plan!, data.profile!, today))}>
            Take the rest day
          </Button>
        )}
        <button className="mt-2 min-h-11 text-sm text-accent underline" onClick={() => setEditing(true)}>
          Redo check-in
        </button>
      </Card>
    );
  }

  if (!editing) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-line bg-white px-4 text-left hover:border-accent"
      >
        <span>
          <span className="block font-semibold">How are you feeling?</span>
          <span className="block text-sm text-muted">10-second check-in before you train</span>
        </span>
        <span className="text-accent" aria-hidden>
          →
        </span>
      </button>
    );
  }

  return (
    <Card>
      <p className="font-bold">How are you today?</p>
      <p className="mb-3 text-sm text-muted">10 seconds. It helps the plan meet you where you are.</p>
      <div className="space-y-3">
        {SCALES.map((sc) => (
          <div key={sc.key}>
            <div className="flex justify-between text-sm">
              <span className="font-semibold">{sc.label}</span>
              <span className="text-muted">
                {sc.low} → {sc.high}
              </span>
            </div>
            <div className="mt-1 grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Chip key={n} active={c[sc.key] === n} onClick={() => setC({ ...c, [sc.key]: n })} className="px-0">
                  {n}
                </Chip>
              ))}
            </div>
          </div>
        ))}
        <div>
          <p className="text-sm font-semibold">Feeling sick?</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {(
              [
                ["no", "No"],
                ["above_neck", "Head cold only"],
                ["below_neck", "Chest, fever or aches"],
              ] as [CheckinT["sick"], string][]
            ).map(([v, l]) => (
              <Chip key={v} active={c.sick === v} onClick={() => setC({ ...c, sick: v })}>
                {l}
              </Chip>
            ))}
          </div>
        </div>
        <Button
          className="w-full"
          onClick={() => {
            saveCheckin({ ...c, date: today });
            setEditing(false);
          }}
        >
          Check in
        </Button>
      </div>
    </Card>
  );
}

