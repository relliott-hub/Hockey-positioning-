"use client";

import { useState } from "react";
import { Card, Chip, SectionTitle } from "@/components/ui";
import { VolumeChart } from "@/components/VolumeChart";
import { fmtMin, mondayOf } from "@/lib/engine/dates";
import { isTri } from "@/lib/engine/raceConfig";
import { adherence, blockAdherence, sessionsInWeek, totalShowUps, weeklyVolume, weekStreak } from "@/lib/engine/stats";
import { useStore } from "@/lib/store";

function Meter({ value, label }: { value: number; label: string }) {
  const pct = Math.round(value * 100);
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="first-letter:uppercase">{label}</span>
        <span className="font-semibold tabular-nums">{pct}%</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-200" role="img" aria-label={`${label}: ${pct}%`}>
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function Progress() {
  const { data, today } = useStore();
  const plan = data.plan!;
  const tri = isTri(data.profile!.race.type);
  const [mode, setMode] = useState<"actual" | "planned">("actual");
  const streak = weekStreak(plan, today);
  const showUps = totalShowUps(plan);
  const thisWeek = adherence(sessionsInWeek(plan, mondayOf(today)), today);
  const overall = adherence(plan.sessions, today);
  const blocks = blockAdherence(plan, today);
  const vol = weeklyVolume(plan);
  const cur = vol.findIndex((w) => w.monday === mondayOf(today));
  const window = mode === "actual" ? vol.slice(Math.max(0, cur - 11), cur + 1) : vol;
  const loggedMin = plan.sessions.reduce((a, s) => a + (s.log?.actualMin ?? 0), 0);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Progress</h1>

      <div className="grid grid-cols-2 gap-3">
        <Card className="text-center">
          <p className="text-4xl font-bold">{streak}</p>
          <p className="text-sm text-muted">week streak 🔥</p>
        </Card>
        <Card className="text-center">
          <p className="text-4xl font-bold">{showUps}</p>
          <p className="text-sm text-muted">times you showed up</p>
        </Card>
      </div>
      <p className="text-sm text-muted">
        {showUps === 0
          ? "Log your first session and this page starts filling in."
          : `${fmtMin(loggedMin)} of training banked around work and family. Consistency beats any single workout.`}
      </p>
      <p className="text-xs text-muted">A streak week = at least 2 sessions logged. Low bar on purpose: showing up is the habit that matters.</p>

      <section>
        <SectionTitle>Planned vs done</SectionTitle>
        <Card className="space-y-3">
          {thisWeek.planned > 0 ? <Meter value={thisWeek.score} label="This week so far" /> : <p className="text-sm text-muted">Nothing due yet this week.</p>}
          {overall.planned > 0 && <Meter value={overall.score} label="Whole plan so far" />}
          {blocks.map((b) => (
            <Meter key={b.phase} value={b.adherence.score} label={`${b.phase} block`} />
          ))}
          <p className="text-xs text-muted">Done counts fully, partly done counts half. Sessions the plan let go to make room never count against you.</p>
        </Card>
      </section>

      <section>
        <SectionTitle>Weekly volume</SectionTitle>
        <Card>
          <div className="mb-3 flex gap-2">
            <Chip active={mode === "actual"} onClick={() => setMode("actual")}>
              What you did
            </Chip>
            <Chip active={mode === "planned"} onClick={() => setMode("planned")}>
              Whole season plan
            </Chip>
          </div>
          <VolumeChart weeks={window} mode={mode} sports={tri ? ["swim", "bike", "run", "strength"] : ["run", "strength"]} />
        </Card>
      </section>
    </div>
  );
}
