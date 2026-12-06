"use client";

import { useState } from "react";
import { SessionDetail, SessionRow } from "@/components/Session";
import { Badge, Card, Sheet } from "@/components/ui";
import { addDays, DAY_NAMES, dayIndex, fmtMin, mondayOf, prettyDate } from "@/lib/engine/dates";
import { adherence, intensitySplit, sessionsInWeek } from "@/lib/engine/stats";
import { useStore } from "@/lib/store";

const PHASE_NOTE: Record<string, string> = {
  base: "Building your aerobic engine with mostly easy work.",
  build: "Adding race-specific work on top of your base.",
  peak: "Your biggest, most race-like weeks.",
  taper: "Less volume, same sharpness. Fatigue drains away; fitness stays.",
  race: "Race week. Stay fresh, trust the work.",
  recovery: "Easy movement only. Let your body rebuild.",
};

export default function WeekView() {
  const { data, today } = useStore();
  const plan = data.plan!;
  const [monday, setMonday] = useState(mondayOf(today));
  const [openId, setOpenId] = useState<string | null>(null);
  const week = plan.weeks.find((w) => w.start === monday);
  const sessions = sessionsInWeek(plan, monday);
  const active = sessions.filter((s) => s.status !== "removed" && s.sport !== "race" && !s.extra);
  const total = active.reduce((a, s) => a + s.durationMin, 0);
  const split = intensitySplit(sessions);
  const adh = adherence(sessions, today);
  const first = plan.weeks[0]?.start ?? monday;
  const last = plan.weeks.at(-1)?.start ?? monday;
  const open = plan.sessions.find((s) => s.id === openId);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <button
          className="min-h-11 min-w-11 rounded-full border border-line bg-white text-lg disabled:opacity-30"
          onClick={() => setMonday(addDays(monday, -7))}
          disabled={monday <= first}
          aria-label="Previous week"
        >
          ‹
        </button>
        <div className="text-center">
          <h1 className="text-lg font-bold">{monday === mondayOf(today) ? "This week" : `Week of ${prettyDate(monday)}`}</h1>
          {week && (
            <p className="text-sm text-muted">
              Week {week.index + 1} of {plan.weeks.length} · <span className="capitalize">{week.phase}</span>
            </p>
          )}
        </div>
        <button
          className="min-h-11 min-w-11 rounded-full border border-line bg-white text-lg disabled:opacity-30"
          onClick={() => setMonday(addDays(monday, 7))}
          disabled={monday >= last}
          aria-label="Next week"
        >
          ›
        </button>
      </header>

      {week && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {week.isCutback && <Badge tone="accent">Easier week</Badge>}
            {week.reentry && <Badge tone="accent">Easing back in</Badge>}
            <span className="text-sm text-muted">{PHASE_NOTE[week.phase]}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span>
              <span className="font-bold">{fmtMin(total)}</span> planned
            </span>
            {adh.planned > 0 && (
              <span>
                <span className="font-bold">{adh.done + adh.partial}</span> of {adh.planned} done so far
              </span>
            )}
          </div>
          {split.totalMin > 0 && (
            <div>
              <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${split.easyPct}% easy, ${split.hardPct}% hard`}>
                <span className="rounded-l-full bg-accent" style={{ width: `${split.easyPct}%` }} />
                {split.hardPct > 0 && <span className="rounded-r-full bg-ink" style={{ width: `${split.hardPct}%` }} />}
              </div>
              <p className="mt-1 text-xs text-muted">
                {split.easyPct}% easy · {split.hardPct}% hard. Mostly easy on purpose (80/20).
              </p>
            </div>
          )}
        </Card>
      )}

      <div className="space-y-4">
        {Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) => {
          const ss = sessions.filter((s) => s.date === d);
          return (
            <section key={d} aria-label={DAY_NAMES[dayIndex(d)]}>
              <h2 className={`mb-1.5 text-sm font-semibold ${d === today ? "text-accent" : "text-muted"}`}>
                {d === today ? "Today · " : ""}
                {prettyDate(d)}
              </h2>
              {ss.length ? (
                <div className="space-y-1.5">
                  {ss.map((s) => (
                    <SessionRow key={s.id} s={s} onOpen={() => setOpenId(s.id)} />
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-line px-3 py-2.5 text-sm text-muted">Rest</p>
              )}
            </section>
          );
        })}
      </div>

      <Sheet open={!!open} onClose={() => setOpenId(null)} title="Session">
        {open && <SessionDetail s={open} showDate />}
      </Sheet>
    </div>
  );
}
