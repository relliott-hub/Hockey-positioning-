import { addDays, dayIndex, daysBetween, DAY_NAMES, mondayOf } from "./dates";
import { generatePlan } from "./plan";
import { sessionTitle } from "../content/titles";
import { ENDURANCE_SPORTS, MIN_DURATION, enforcePolarized, hardMinutesFor } from "./weekBuilder";
import type { ChangeResult, DateStr, Plan, Profile, Session } from "./types";

// Rescheduling rules:
// 1. Never stack missed volume onto another day. Nothing ever gets longer.
// 2. Key sessions are protected: they move into a slot held by filler or
//    support work, which is let go ("removed", not counted against the user).
// 3. Non-key sessions that are missed are simply let go.
// 4. Keep hard days apart where possible.
// 5. After real time off, rebuild from where the user actually is.

const clone = (p: Plan): Plan => ({ ...p, sessions: p.sessions.map((s) => ({ ...s })), weeks: p.weeks.map((w) => ({ ...w })) });
const isEndurance = (s: Session) => ENDURANCE_SPORTS.includes(s.sport);
const isOpen = (s: Session) => s.status === "planned";
const PRIORITY_RANK = { key: 0, support: 1, filler: 2 } as const;
const isHard = (s: Session) => s.hardMin > 0 || s.kind === "long_run" || s.kind === "long_ride" || s.kind === "brick";

function dayCapacity(profile: Profile, date: DateStr) {
  return profile.availability[dayIndex(date)].minutes;
}

function weekDates(date: DateStr): DateStr[] {
  const mon = mondayOf(date);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

interface Candidate {
  date: DateStr;
  displaced: Session[];
  fits: number;
  score: number;
}

/**
 * Find the best other day this week for a key session, from `today` on.
 * A day qualifies if it is empty, or its endurance session is lower priority.
 */
function findSlot(plan: Plan, profile: Profile, s: Session, today: DateStr): Candidate | null {
  const raceDate = plan.raceDate;
  const cands: Candidate[] = [];
  for (const date of weekDates(s.date)) {
    if (date === s.date || date < today || date >= raceDate) continue;
    const cap = dayCapacity(profile, date);
    if (cap < MIN_DURATION[s.kind]) continue;
    const onDay = plan.sessions.filter((x) => x.date === date && x.status !== "removed");
    if (onDay.some((x) => x.status !== "planned")) continue; // already trained that day
    const endur = onDay.filter(isEndurance);
    if (endur.some((x) => PRIORITY_RANK[x.priority] <= PRIORITY_RANK[s.priority])) continue;
    if (s.sport === "swim" && s.kind !== "open_water" && !profile.equipment.poolDays[dayIndex(date)]) continue;
    // Keep strength/mobility if they still fit after the move.
    const addOns = onDay.filter((x) => !isEndurance(x));
    const fits = Math.min(s.durationMin, cap);
    const displaced = [...endur];
    let used = fits;
    for (const a of addOns) {
      if (used + a.durationMin > cap) displaced.push(a);
      else used += a.durationMin;
    }
    let score = fits / s.durationMin * 100;
    score -= endur.reduce((a, x) => a + (x.priority === "support" ? 15 : 5), 0);
    // Avoid back-to-back hard days.
    for (const d of [addDays(date, -1), addDays(date, 1)]) {
      if (plan.sessions.some((x) => x.date === d && x.id !== s.id && isOpen(x) && isHard(x))) score -= 25;
    }
    // Sooner is better (fresher plan), but only slightly.
    score -= Math.max(0, daysBetween(today, date)) * 2;
    if (profile.availability[dayIndex(date)].longOk && (s.kind.startsWith("long") || s.kind === "brick")) score += 15;
    cands.push({ date, displaced, fits, score });
  }
  cands.sort((a, b) => b.score - a.score);
  // A key session squeezed under ~70% of its length loses most of its point.
  const best = cands.find((c) => c.fits >= s.durationMin * 0.7);
  return best ?? null;
}

function moveInto(plan: Plan, profile: Profile, s: Session, c: Candidate): string {
  const from = s.date;
  for (const d of c.displaced) {
    d.status = "removed";
    d.note = `Let go to make room for your ${sessionTitle(s).toLowerCase()}.`;
  }
  s.movedFrom = s.movedFrom ?? from;
  s.date = c.date;
  if (c.fits < s.durationMin) {
    s.durationMin = c.fits;
    s.hardMin = Math.min(s.hardMin, hardMinutesFor(s.kind, s.phase, c.fits, profile, s.reentry));
  }
  s.note = `Moved from ${DAY_NAMES[dayIndex(from)]}.`;
  const lost = c.displaced.filter(isEndurance);
  const swapped = lost.length ? ` ${DAY_NAMES[dayIndex(c.date)]}'s ${sessionTitle(lost[0]).toLowerCase()} steps aside.` : "";
  return `Moved your ${sessionTitle(s).toLowerCase()} to ${DAY_NAMES[dayIndex(c.date)]}.${swapped} Nothing gets piled on.`;
}

/** User missed or skipped a session. Protect it if it's key; otherwise let it go. */
export function skipSession(plan: Plan, profile: Profile, id: string, today: DateStr): ChangeResult {
  const next = clone(plan);
  const s = next.sessions.find((x) => x.id === id);
  if (!s) return { plan, message: "" };

  if (s.priority === "key" && isEndurance(s) && s.kind !== "race") {
    const c = findSlot(next, profile, s, today);
    if (c) {
      const message = moveInto(next, profile, s, c);
      enforcePolarized(next.sessions.filter((x) => mondayOf(x.date) === mondayOf(c.date)));
      return { plan: next, message };
    }
    s.status = "skipped";
    return {
      plan: next,
      message: `No room for the ${sessionTitle(s).toLowerCase()} this week, and that's okay. One missed session won't decide your race. The rest of your plan stays as is.`,
    };
  }

  s.status = "skipped";
  const what = s.sport === "strength" || s.sport === "mobility" ? "It'll be back next week." : "Nothing gets added to the rest of your week.";
  return { plan: next, message: `Skipped. ${what}` };
}

/** "Today went sideways": skip everything still open today. */
export function todayWentSideways(plan: Plan, profile: Profile, today: DateStr): ChangeResult {
  let cur = plan;
  const messages: string[] = [];
  const open = plan.sessions.filter((s) => s.date === today && isOpen(s));
  // Key sessions first, so they get first pick of the remaining days.
  open.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  for (const s of open) {
    const r = skipSession(cur, profile, s.id, addDays(today, 1));
    cur = r.plan;
    if (s.priority === "key" && r.message) messages.push(r.message);
  }
  if (open.length === 0) return { plan, message: "Nothing left on today's plan. Rest up." };
  return {
    plan: cur,
    message: messages.length ? `Today's off. ${messages.join(" ")}` : "Today's off. Your week is unchanged otherwise, with nothing extra added.",
  };
}

/** "I only have N minutes": keep the most valuable part of the session. */
export function shortenSession(plan: Plan, profile: Profile, id: string, minutes: number): ChangeResult {
  const next = clone(plan);
  const s = next.sessions.find((x) => x.id === id);
  if (!s) return { plan, message: "" };
  const m = Math.max(10, Math.min(minutes, s.durationMin));
  s.durationMin = m;
  s.shortened = m < s.plannedMin;
  if (s.kind === "brick" && s.brickRunMin) s.brickRunMin = Math.min(s.brickRunMin, Math.max(5, Math.round(m * 0.25)));
  // Short versions keep intensity where intensity is the point; long sessions become steady aerobic work.
  if (s.kind === "quality_run" || s.kind === "quality_ride") {
    s.hardMin = Math.max(0, Math.min(s.hardMin, Math.round((m - 15) * 0.5)));
  } else if (s.kind === "long_run" || s.kind === "long_ride") {
    s.hardMin = 0;
  } else {
    s.hardMin = Math.min(s.hardMin, hardMinutesFor(s.kind, s.phase, m, profile, s.reentry));
  }
  return { plan: next, message: `Done. Here's the best ${m}-minute version of today's session.` };
}

/** Readiness check or user choice: same session, all easy. */
export function makeEasy(plan: Plan, id: string): ChangeResult {
  const next = clone(plan);
  const s = next.sessions.find((x) => x.id === id);
  if (!s) return { plan, message: "" };
  s.easyOverride = true;
  s.hardMin = 0;
  return { plan: next, message: "Switched to an easy version. Banking easy time is never wasted." };
}

/** Move a session to a chosen day this week. Swaps with a key session there; lets lower-priority work go. */
export function moveSession(plan: Plan, profile: Profile, id: string, target: DateStr): ChangeResult {
  const next = clone(plan);
  const s = next.sessions.find((x) => x.id === id);
  if (!s || s.date === target) return { plan, message: "" };
  const from = s.date;
  const there = next.sessions.filter((x) => x.date === target && isOpen(x) && isEndurance(x));
  const sameOrHigher = there.filter((x) => PRIORITY_RANK[x.priority] <= PRIORITY_RANK[s.priority]);
  const cap = dayCapacity(profile, target);
  let msg: string;
  if (sameOrHigher.length && isEndurance(s)) {
    // Swap the two days.
    for (const x of sameOrHigher) {
      x.movedFrom = x.movedFrom ?? x.date;
      x.date = from;
      x.note = `Swapped with ${DAY_NAMES[dayIndex(target)]}.`;
    }
    msg = `Swapped ${DAY_NAMES[dayIndex(from)]} and ${DAY_NAMES[dayIndex(target)]}.`;
  } else {
    for (const x of there) {
      if (!isEndurance(s)) continue;
      x.status = "removed";
      x.note = `Let go to make room for your ${sessionTitle(s).toLowerCase()}.`;
    }
    msg = `Moved to ${DAY_NAMES[dayIndex(target)]}.`;
  }
  s.movedFrom = s.movedFrom ?? from;
  s.date = target;
  s.note = `Moved from ${DAY_NAMES[dayIndex(from)]}.`;
  if (cap > 0 && s.durationMin > cap) {
    s.durationMin = cap;
    msg += ` Trimmed to ${cap} min to fit your ${DAY_NAMES[dayIndex(target)]} window.`;
  }
  enforcePolarized(next.sessions.filter((x) => mondayOf(x.date) === mondayOf(target)));
  return { plan: next, message: msg };
}

export function logSession(
  plan: Plan,
  id: string,
  status: "done" | "partial" | "skipped",
  log: { actualMin?: number; distanceKm?: number; rpe?: number; note?: string },
): Plan {
  const next = clone(plan);
  const s = next.sessions.find((x) => x.id === id);
  if (!s) return plan;
  s.status = status;
  s.log =
    status === "skipped"
      ? undefined
      : {
          actualMin: log.actualMin ?? (status === "partial" ? Math.round(s.durationMin / 2) : s.durationMin),
          distanceKm: log.distanceKm,
          rpe: log.rpe,
          note: log.note,
          loggedAt: new Date().toISOString(),
        };
  return next;
}

export function undoLog(plan: Plan, id: string): Plan {
  const next = clone(plan);
  const s = next.sessions.find((x) => x.id === id);
  if (s) {
    s.status = "planned";
    s.log = undefined;
  }
  return next;
}

/** Past days with open sessions the user never logged. */
export function unloggedPastDays(plan: Plan, today: DateStr): DateStr[] {
  const days = new Set<DateStr>();
  for (const s of plan.sessions) {
    if (s.date < today && s.status === "planned" && isEndurance(s)) days.add(s.date);
  }
  return [...days].sort();
}

/** Days since the user last logged any session (done or partial). */
export function daysSinceLastTraining(plan: Plan, today: DateStr): number | null {
  const done = plan.sessions.filter((s) => (s.status === "done" || s.status === "partial") && s.date <= today);
  if (!done.length) return null;
  const last = done.map((s) => s.date).sort().at(-1)!;
  return daysBetween(last, today);
}

/**
 * Detraining-aware return volume. Very little aerobic fitness is lost in the
 * first week off; losses become meaningful after 2-4 weeks (Mujika & Padilla 2000).
 */
export function returnFactor(daysOff: number): number {
  if (daysOff < 5) return 0.95;
  if (daysOff < 10) return 0.8;
  if (daysOff < 21) return 0.65;
  return 0.5;
}

/**
 * Rebuild the plan from today. History is kept exactly as it happened: unlogged
 * past sessions are marked skipped, not quietly counted. Future weeks are
 * regenerated from the user's real recent volume.
 */
export function rebuildFromToday(plan: Plan, profile: Profile, today: DateStr, reason: string, daysOff = 0): ChangeResult {
  const history = plan.sessions
    .filter((s) => s.date < today)
    .map((s) => (s.status === "planned" ? { ...s, status: "skipped" as const, note: "Not logged." } : { ...s }));

  // Recent volume: what was actually done in the 3 weeks before the gap.
  const gapStart = addDays(today, -daysOff);
  const windowStart = addDays(gapStart, -21);
  const recentMin = history
    .filter((s) => s.date >= windowStart && s.date < gapStart && s.log)
    .reduce((a, s) => a + (s.log?.actualMin ?? 0), 0);
  const recentWeekly = recentMin / 3;
  const plannedWeekly =
    plan.weeks.find((w) => w.start === mondayOf(gapStart))?.targetMin ?? profile.fitness.weeklyHours * 60;
  const base = recentWeekly > 30 ? Math.max(recentWeekly, plannedWeekly * 0.6) : plannedWeekly;
  const startMin = Math.round(base * (daysOff > 0 ? returnFactor(daysOff) : 1));

  const fresh = generatePlan(profile, today, {
    generation: plan.generation + 1,
    startMin,
    reentry: daysOff >= 5,
  });
  const thisMonday = mondayOf(today);
  const keptWeeks = plan.weeks.filter((w) => w.start < thisMonday);
  const offset = keptWeeks.length;
  const weeks = [...keptWeeks, ...fresh.weeks.map((w) => ({ ...w, index: w.index + offset }))];
  const sessions = [...history, ...fresh.sessions.map((s) => ({ ...s, weekIndex: s.weekIndex + offset }))];

  const next: Plan = {
    ...fresh,
    startDate: plan.startDate,
    weeks,
    sessions,
    rebuilds: [...plan.rebuilds, { date: today, reason }],
  };
  const msg =
    daysOff >= 5
      ? `Rebuilt from today. This week eases you back in with easy sessions only, then the plan builds again toward race day. Nothing from the missed days is carried over.`
      : `Your plan is rebuilt from today around your new schedule.`;
  return { plan: next, message: msg };
}
