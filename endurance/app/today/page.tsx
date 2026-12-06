"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckinCard } from "@/components/Checkin";
import { useAutoSync, useStravaCallback } from "@/components/Strava";
import { SessionDetail, SessionRow } from "@/components/Session";
import { Button, Card, SectionTitle, Sheet } from "@/components/ui";
import { describeSession } from "@/lib/content/workouts";
import { addDays, dayIndex, daysBetween, DAY_SHORT, fmtMin, mondayOf, prettyDate } from "@/lib/engine/dates";
import { RACE_LABEL } from "@/lib/engine/raceConfig";
import { daysSinceLastTraining, rebuildFromToday, todayWentSideways, unloggedPastDays } from "@/lib/engine/reschedule";
import { sessionsInWeek, totalShowUps, weekStreak } from "@/lib/engine/stats";
import type { Session } from "@/lib/engine/types";
import { useStore } from "@/lib/store";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function Today() {
  const { data, today, apply } = useStore();
  const plan = data.plan!;
  const profile = data.profile!;
  const [open, setOpen] = useState<Session | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const { syncStrava } = useStore();
  useAutoSync();
  useStravaCallback(() => void syncStrava());

  const todays = plan.sessions.filter((s) => s.date === today && s.status !== "removed");
  const endurance = todays.filter((s) => s.sport !== "strength" && s.sport !== "mobility");
  const main = endurance.find((s) => s.status === "planned") ?? endurance[0] ?? todays[0];
  const others = todays.filter((s) => s !== main);
  const anyOpen = todays.some((s) => s.status === "planned");

  const daysToRace = daysBetween(today, plan.raceDate);
  const week = plan.weeks.find((w) => w.start === mondayOf(today));
  const streak = weekStreak(plan, today);
  const showUps = totalShowUps(plan);

  // Detect real time away: no training logged for 5+ days while sessions were planned.
  const unlogged = unloggedPastDays(plan, today).filter((d) => d >= addDays(today, -14));
  const since = daysSinceLastTraining(plan, today);
  const gapDays = since ?? (unlogged.length ? daysBetween(unlogged[0], today) : 0);
  const lastRebuild = plan.rebuilds.at(-1)?.date;
  const showRebuild = !dismissed && unlogged.length >= 3 && gapDays >= 5 && lastRebuild !== today;

  const nextUp = plan.sessions.filter((s) => s.date > today && s.status === "planned" && s.sport !== "mobility").slice(0, 3);
  const weekSessions = sessionsInWeek(plan, mondayOf(today));

  return (
    <div className="space-y-5">
      <header>
        <p className="text-sm text-muted">{prettyDate(today)}</p>
        <h1 className="text-2xl font-bold">{greeting()}</h1>
        <p className="text-sm text-muted">
          {daysToRace > 0
            ? `${daysToRace} days to your ${profile.race.type === "marathon" ? "marathon" : RACE_LABEL[profile.race.type]}${week ? ` · ${week.phase} phase${week.isCutback ? " (easier week)" : ""}` : ""}`
            : daysToRace === 0
              ? "It's race day. You've earned this."
              : "Race done. Recovery is part of the plan."}
        </p>
      </header>

      {showRebuild && (
        <Card className="border-amber-200 bg-amber-50">
          <p className="font-bold">Looks like life got busy. That's normal.</p>
          <p className="mt-1 text-sm">
            About {gapDays} days without a logged session. Want to rebuild from today? You'll ease back in with an easy week, nothing from the missed days gets piled on, and the plan still lands on race day.
          </p>
          <div className="mt-3 flex gap-2">
            <Button className="flex-1" onClick={() => apply(rebuildFromToday(plan, profile, today, "Time away", gapDays))}>
              Rebuild from today
            </Button>
            <Button kind="secondary" onClick={() => setDismissed(true)}>
              Not now
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted">Actually trained but didn't log it? Just log those sessions in the Week tab instead.</p>
        </Card>
      )}

      {todays.length > 0 && anyOpen && <CheckinCard todaySessions={todays} />}

      {main ? (
        <section aria-label="Today's session">
          <SectionTitle>Today</SectionTitle>
          <Card>
            <SessionDetail s={main} />
          </Card>
          {others.length > 0 && (
            <div className="mt-3 space-y-2">
              {others.map((s) => (
                <SessionRow key={s.id} s={s} onOpen={() => setOpen(s)} />
              ))}
            </div>
          )}
          {anyOpen && (
            <button
              className="mt-4 min-h-12 w-full rounded-xl border border-dashed border-line text-sm font-medium text-muted hover:border-accent hover:text-accent"
              onClick={() => apply(todayWentSideways(plan, profile, today))}
            >
              Today went sideways? Clear today and reshuffle the week
            </button>
          )}
        </section>
      ) : (
        <Card>
          <p className="text-lg font-bold">Rest day 🌿</p>
          <p className="mt-1 text-muted">Recovery is when the training actually sinks in. Enjoy the time with your people.</p>
        </Card>
      )}

      <section>
        <SectionTitle>This week</SectionTitle>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }, (_, i) => addDays(mondayOf(today), i)).map((d, i) => {
            const ss = weekSessions.filter((s) => s.date === d && s.status !== "removed" && s.sport !== "mobility");
            const done = ss.length > 0 && ss.every((s) => s.status === "done" || s.status === "partial");
            const some = ss.some((s) => s.status === "done" || s.status === "partial");
            return (
              <Link
                key={d}
                href="/week"
                className={`flex flex-col items-center rounded-xl border py-2 text-xs ${d === today ? "border-accent" : "border-line"} bg-white`}
              >
                <span className="font-semibold">{DAY_SHORT[i]}</span>
                <span className="mt-1 text-base" aria-label={done ? "done" : some ? "partly done" : ss.length ? "planned" : "rest"}>
                  {done ? "✅" : some ? "◐" : ss.length ? "○" : "·"}
                </span>
              </Link>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-muted">
          {streak > 0
            ? `🔥 ${streak} week${streak > 1 ? "s" : ""} in a row of showing up. That's the habit that gets you to the start line.`
            : showUps > 0
              ? `${showUps} session${showUps > 1 ? "s" : ""} logged so far. Every one counts.`
              : "Your first logged session starts your streak."}
        </p>
      </section>

      {nextUp.length > 0 && (
        <section>
          <SectionTitle>Coming up</SectionTitle>
          <div className="space-y-2">
            {nextUp.map((s) => (
              <div key={s.id} className="flex items-center gap-3 text-sm">
                <span className="w-16 text-muted">{s.date === addDays(today, 1) ? "Tomorrow" : DAY_SHORT[dayIndex(s.date)]}</span>
                <span className="flex-1 font-medium">{describeSession(s, profile).title}</span>
                <span className="text-muted">{fmtMin(s.durationMin)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title="Session">
        {open && <SessionDetail s={plan.sessions.find((x) => x.id === open.id) ?? open} showDate />}
      </Sheet>
    </div>
  );
}
