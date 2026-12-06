import { addDays, mondayOf } from "./dates";
import { ENDURANCE_SPORTS } from "./weekBuilder";
import type { DateStr, Phase, Plan, Session, Sport } from "./types";

// Adherence and consistency. Sessions the rescheduler let go ("removed") never
// count against the user. Future sessions don't count yet.

export interface Adherence {
  planned: number;
  done: number;
  partial: number;
  skipped: number;
  /** 0..1, done = 1, partial = 0.5 */
  score: number;
  plannedMin: number;
  actualMin: number;
}

function counted(s: Session, today: DateStr) {
  // Extra (unplanned) training never changes adherence, up or down.
  return !s.extra && s.status !== "removed" && (s.date < today || s.status !== "planned");
}

export function adherence(sessions: Session[], today: DateStr): Adherence {
  const list = sessions.filter((s) => counted(s, today));
  const done = list.filter((s) => s.status === "done").length;
  const partial = list.filter((s) => s.status === "partial").length;
  const skipped = list.length - done - partial;
  return {
    planned: list.length,
    done,
    partial,
    skipped,
    score: list.length ? (done + partial * 0.5) / list.length : 0,
    plannedMin: list.reduce((a, s) => a + s.plannedMin, 0),
    actualMin: list.reduce((a, s) => a + (s.log?.actualMin ?? 0), 0),
  };
}

export function sessionsInWeek(plan: Plan, monday: DateStr): Session[] {
  const end = addDays(monday, 7);
  return plan.sessions.filter((s) => s.date >= monday && s.date < end);
}

export function blockAdherence(plan: Plan, today: DateStr): { phase: Phase; adherence: Adherence }[] {
  const phases: Phase[] = ["base", "build", "peak", "taper", "race", "recovery"];
  return phases
    .map((phase) => ({ phase, adherence: adherence(plan.sessions.filter((s) => s.phase === phase), today) }))
    .filter((b) => b.adherence.planned > 0);
}

export type VolumeSport = "swim" | "bike" | "run" | "strength";

export interface WeekVolume {
  monday: DateStr;
  planned: Record<VolumeSport, number>;
  actual: Record<VolumeSport, number>;
}

const empty = (): Record<VolumeSport, number> => ({ swim: 0, bike: 0, run: 0, strength: 0 });

function addTo(r: Record<VolumeSport, number>, s: Session, min: number) {
  if (s.sport === "brick") {
    const run = Math.min(min, s.brickRunMin ?? 15);
    r.run += run;
    r.bike += min - run;
  } else if (s.sport === "run" || s.sport === "bike" || s.sport === "swim") r[s.sport] += min;
  else if (s.sport === "strength" || s.sport === "mobility") r.strength += min;
}

export function weeklyVolume(plan: Plan): WeekVolume[] {
  const weeks = new Map<DateStr, WeekVolume>();
  for (const w of plan.weeks) weeks.set(w.start, { monday: w.start, planned: empty(), actual: empty() });
  for (const s of plan.sessions) {
    const m = mondayOf(s.date);
    if (!weeks.has(m)) weeks.set(m, { monday: m, planned: empty(), actual: empty() });
    const w = weeks.get(m)!;
    if (s.sport === "race") continue;
    if (s.status !== "removed" && !s.extra) addTo(w.planned, s, s.durationMin);
    if (s.log) addTo(w.actual, s, s.log.actualMin);
  }
  return [...weeks.values()].sort((a, b) => (a.monday < b.monday ? -1 : 1));
}

/**
 * Consecutive weeks (ending with the current one, if it already counts, or
 * last week) where the user showed up at least twice. Showing up is the habit
 * that matters; the threshold is deliberately low.
 */
export function weekStreak(plan: Plan, today: DateStr, minSessions = 2): number {
  const showed = (monday: DateStr) =>
    sessionsInWeek(plan, monday).filter((s) => s.status === "done" || s.status === "partial").length >= minSessions;
  let monday = mondayOf(today);
  if (!showed(monday)) monday = addDays(monday, -7);
  let n = 0;
  while (showed(monday)) {
    n++;
    monday = addDays(monday, -7);
  }
  return n;
}

export function totalShowUps(plan: Plan): number {
  return plan.sessions.filter((s) => s.status === "done" || s.status === "partial").length;
}

/** Hard-minute share of endurance time for a set of sessions (for the 80/20 bar). */
export function intensitySplit(sessions: Session[]): { easyPct: number; hardPct: number; totalMin: number } {
  const e = sessions.filter((s) => ENDURANCE_SPORTS.includes(s.sport as Sport) && s.status !== "removed");
  const total = e.reduce((a, s) => a + s.durationMin, 0);
  const hard = e.reduce((a, s) => a + s.hardMin, 0);
  if (!total) return { easyPct: 100, hardPct: 0, totalMin: 0 };
  const hardPct = Math.round((hard / total) * 100);
  return { easyPct: 100 - hardPct, hardPct, totalMin: total };
}
