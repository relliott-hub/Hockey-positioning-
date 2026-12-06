import { addDays, daysBetween } from "../engine/dates";
import type { DateStr, Plan, Session, SessionKind, Sport } from "../engine/types";

// Strava import, as pure functions: map activities, match them to planned
// sessions, and estimate starting fitness. No network code here.
//
// Real-world data is messy. Wearable syncs (e.g. WHOOP) create "Workout"
// entries with no sport and 0 km, and sometimes runs with 0 km but a real
// moving time. So time is the primary measure and generic workouts are
// ignored rather than guessed at.

/** The subset of Strava's SummaryActivity we use (API v3). */
export interface StravaActivity {
  id: number | string;
  name?: string;
  sport_type?: string;
  type?: string;
  start_date_local: string; // local time, formatted with a trailing Z
  moving_time: number; // seconds
  elapsed_time?: number;
  distance?: number; // metres
}

export type ImportSport = "run" | "bike" | "swim" | "strength" | "mobility" | "other";

export interface ImportedActivity {
  id: string;
  date: DateStr;
  sport: ImportSport;
  minutes: number;
  km?: number;
  name: string;
}

const SPORT_MAP: Record<string, ImportSport> = {
  Run: "run",
  TrailRun: "run",
  VirtualRun: "run",
  Ride: "bike",
  VirtualRide: "bike",
  GravelRide: "bike",
  MountainBikeRide: "bike",
  Velomobile: "bike",
  Swim: "swim",
  WeightTraining: "strength",
  Crossfit: "strength",
  Yoga: "mobility",
  Pilates: "mobility",
};

export function mapActivity(a: StravaActivity): ImportedActivity {
  const sportType = a.sport_type ?? a.type ?? "";
  const km = a.distance && a.distance > 0 ? Math.round(a.distance / 10) / 100 : undefined;
  return {
    id: String(a.id),
    date: a.start_date_local.slice(0, 10),
    sport: SPORT_MAP[sportType] ?? "other",
    minutes: Math.round((a.moving_time || a.elapsed_time || 0) / 60),
    km,
    name: a.name ?? sportType,
  };
}

function fits(s: Session, sport: ImportSport): boolean {
  if (sport === "run") return s.sport === "run" || s.sport === "brick" || s.sport === "race";
  if (sport === "bike") return s.sport === "bike" || s.sport === "brick" || s.sport === "race";
  if (sport === "swim") return s.sport === "swim" || s.sport === "race";
  if (sport === "strength") return s.sport === "strength";
  if (sport === "mobility") return s.sport === "mobility";
  return false;
}

const EXTRA_KIND: Partial<Record<ImportSport, { kind: SessionKind; sport: Sport }>> = {
  run: { kind: "easy_run", sport: "run" },
  bike: { kind: "easy_ride", sport: "bike" },
  swim: { kind: "swim_technique", sport: "swim" },
  strength: { kind: "strength", sport: "strength" },
};

export interface ImportResult {
  plan: Plan;
  matched: number;
  extras: number;
  ignored: number;
  importedIds: string[];
}

/**
 * Apply activities to the plan. Each activity marks the best open planned
 * session of the same sport on the same day as done (or partly done if it
 * was under half the planned time). Unmatched runs/rides/swims/strength
 * become "extra" sessions: they count toward volume and showing up, never
 * against adherence. Generic workouts are ignored. Already-imported ids are skipped.
 */
export function applyActivities(plan: Plan, activities: ImportedActivity[], alreadyImported: string[], today: DateStr): ImportResult {
  const seen = new Set(alreadyImported);
  const next: Plan = { ...plan, sessions: plan.sessions.map((s) => ({ ...s })) };
  let matched = 0;
  let extras = 0;
  let ignored = 0;
  const importedIds: string[] = [];
  // Only training from the day the plan began counts (the first week usually starts mid-week).
  const planned = next.sessions.filter((s) => !s.extra);
  const start = planned.reduce((m, s) => (s.date < m ? s.date : m), planned[0]?.date ?? next.startDate);

  for (const a of [...activities].sort((x, y) => (x.date < y.date ? -1 : 1))) {
    if (seen.has(a.id)) continue;
    if (a.date > today || a.date < start || a.minutes < 5) {
      ignored++;
      continue;
    }
    if (a.sport === "other" || a.sport === "mobility") {
      // Mobility only counts if it matches a planned mobility session.
      const mob = a.sport === "mobility" ? next.sessions.find((s) => s.date === a.date && s.status === "planned" && fits(s, a.sport)) : undefined;
      if (!mob) {
        ignored++;
        continue;
      }
    }
    const candidates = next.sessions.filter((s) => s.date === a.date && s.status === "planned" && fits(s, a.sport));
    candidates.sort((x, y) => Math.abs(x.durationMin - a.minutes) - Math.abs(y.durationMin - a.minutes));
    const target = candidates[0];
    let swap: Session | undefined;
    const log = { actualMin: a.minutes, distanceKm: a.km, loggedAt: new Date().toISOString(), source: "strava" as const, stravaId: a.id };
    if (target) {
      target.status = a.minutes >= target.durationMin * 0.5 ? "done" : "partial";
      target.log = log;
      matched++;
    } else if (
      (a.sport === "run" || a.sport === "bike" || a.sport === "swim") &&
      (swap = next.sessions.find((s) => s.date === a.date && s.status === "planned" && ["run", "bike", "swim", "brick"].includes(s.sport)))
    ) {
      // Different sport than planned (a run instead of the ride). Showing up
      // still counts: partly done, with a note so the user sees why.
      swap.status = "partial";
      swap.log = log;
      swap.note = `Swapped for a ${a.minutes} min ${a.sport === "bike" ? "ride" : a.sport} (from Strava).`;
      matched++;
    } else {
      const ek = EXTRA_KIND[a.sport];
      if (!ek) {
        ignored++;
        continue;
      }
      const week = next.weeks.filter((w) => w.start <= a.date).at(-1);
      next.sessions.push({
        id: `strava-${a.id}`,
        date: a.date,
        weekIndex: week?.index ?? 0,
        phase: week?.phase ?? "base",
        kind: ek.kind,
        sport: ek.sport,
        priority: "filler",
        durationMin: a.minutes,
        plannedMin: a.minutes,
        hardMin: 0,
        status: "done",
        log,
        extra: true,
        note: `From Strava: ${a.name}`,
      });
      extras++;
    }
    importedIds.push(a.id);
  }
  next.sessions.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  return { plan: next, matched, extras, ignored, importedIds };
}

export interface FitnessEstimate {
  weeklyHours: number;
  longestRunMin: number;
  longestRideMin: number;
  /** Plain-language notes on what was found, shown before pre-filling. */
  notes: string[];
}

/**
 * Starting point from the last 4 weeks of endurance training (strength and
 * generic workouts excluded). Uses recent data on purpose: fitness from a
 * race two months ago is not today's fitness.
 */
export function estimateFitness(activities: ImportedActivity[], today: DateStr): FitnessEstimate {
  const from = addDays(today, -28);
  const recent = activities.filter((a) => a.date >= from && a.date <= today);
  const endurance = recent.filter((a) => a.sport === "run" || a.sport === "bike" || a.sport === "swim");
  const hours = endurance.reduce((s, a) => s + a.minutes, 0) / 60 / 4;
  const longest = (sport: ImportSport) => Math.max(0, ...endurance.filter((a) => a.sport === sport).map((a) => a.minutes));
  const notes: string[] = [];
  const strength = recent.filter((a) => a.sport === "strength").length;
  const other = recent.filter((a) => a.sport === "other").length;
  notes.push(`Last 4 weeks: about ${Math.round(hours * 10) / 10} h a week of running, riding and swimming.`);
  if (strength) notes.push(`${strength} strength session${strength > 1 ? "s" : ""}. Great base for durability; not counted as endurance time.`);
  if (other) notes.push(`${other} general "workout" ${other > 1 ? "entries" : "entry"} without a sport ${other > 1 ? "were" : "was"} left out (e.g. wearable-synced workouts).`);

  // Flag a big recent effort that's no longer reflected in current volume.
  const olderLong = activities
    .filter((a) => a.date < from && a.date >= addDays(today, -120) && a.sport === "run" && a.minutes >= 150)
    .sort((x, y) => y.minutes - x.minutes)[0];
  if (olderLong) {
    notes.push(
      `You did a ${Math.round((olderLong.minutes / 60) * 10) / 10} h run ${Math.round(daysBetween(olderLong.date, today) / 7)} weeks ago. That experience helps, but the plan starts from what you're doing now, which is safer after a break.`,
    );
  }
  return {
    weeklyHours: Math.round(hours * 2) / 2,
    longestRunMin: longest("run"),
    longestRideMin: longest("bike"),
    notes,
  };
}
