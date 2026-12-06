import type { Experience, GoalType, RaceType } from "./types";

// Training-load targets per race. These are the minimum-effective-dose numbers
// this app builds toward, drawn from common age-group coaching practice (for
// example, low-volume marathon plans built on 4-6 hours a week, and 70.3 /
// Ironman plans for time-crunched athletes at roughly 6-8 and 9-12 hours).
// They are coaching conventions, not lab-derived thresholds: tune them here.

export interface RaceTargets {
  /** Peak weekly hours below which the goal is not realistic. */
  minPeakHours: number;
  /** Peak weekly hours the plan aims for (capped at what the user has). */
  comfortablePeakHours: number;
  /** Shortest long-session slot (minutes) the race really needs. */
  minLongDayMin: number;
  /** Tri only: second long slot (for the long run). */
  minSecondLongMin: number;
  /** Fewest training days per week that can carry the plan. */
  minDays: number;
}

export const RACE_LABEL: Record<RaceType, string> = {
  marathon: "Marathon",
  half_ironman: "70.3 (half Ironman)",
  ironman: "Full Ironman",
};

export const TARGETS: Record<RaceType, Record<GoalType, RaceTargets>> = {
  marathon: {
    finish: { minPeakHours: 3.5, comfortablePeakHours: 5, minLongDayMin: 120, minSecondLongMin: 0, minDays: 3 },
    time: { minPeakHours: 5, comfortablePeakHours: 6.5, minLongDayMin: 135, minSecondLongMin: 0, minDays: 4 },
  },
  half_ironman: {
    finish: { minPeakHours: 5.5, comfortablePeakHours: 7, minLongDayMin: 150, minSecondLongMin: 60, minDays: 5 },
    time: { minPeakHours: 7.5, comfortablePeakHours: 9.5, minLongDayMin: 180, minSecondLongMin: 75, minDays: 5 },
  },
  ironman: {
    finish: { minPeakHours: 9, comfortablePeakHours: 11, minLongDayMin: 240, minSecondLongMin: 105, minDays: 5 },
    time: { minPeakHours: 11.5, comfortablePeakHours: 14, minLongDayMin: 300, minSecondLongMin: 120, minDays: 6 },
  },
};

/** Minimum build-up in weeks, by experience. */
export const MIN_WEEKS: Record<RaceType, Record<Experience, number>> = {
  marathon: { new: 16, some: 12, experienced: 10 },
  half_ironman: { new: 20, some: 14, experienced: 12 },
  ironman: { new: 30, some: 24, experienced: 18 },
};

/** Taper length in weeks, not counting race week (Bosquet et al. 2007: ~2 weeks is typical). */
export const TAPER_WEEKS: Record<RaceType, number> = {
  marathon: 2,
  half_ironman: 1,
  ironman: 2,
};

export const PEAK_WEEKS: Record<RaceType, number> = {
  marathon: 2,
  half_ironman: 2,
  ironman: 3,
};

/** Cap on the long run, in minutes. Beyond ~3 h the injury cost outweighs the benefit for most age-groupers. */
export const LONG_RUN_CAP: Record<RaceType, number> = {
  marathon: 180,
  half_ironman: 120,
  ironman: 150,
};

export const LONG_RIDE_CAP: Record<RaceType, number> = {
  marathon: 0,
  half_ironman: 210,
  ironman: 330,
};

/** Endurance-time split for triathlon, before the "weakest discipline" adjustment. */
export const TRI_SPLIT: Record<"half_ironman" | "ironman", { swim: number; bike: number; run: number }> = {
  half_ironman: { swim: 0.18, bike: 0.5, run: 0.32 },
  ironman: { swim: 0.15, bike: 0.55, run: 0.3 },
};

export const AMBITION_ORDER: { type: RaceType; goal: GoalType }[] = [
  { type: "marathon", goal: "finish" },
  { type: "marathon", goal: "time" },
  { type: "half_ironman", goal: "finish" },
  { type: "half_ironman", goal: "time" },
  { type: "ironman", goal: "finish" },
  { type: "ironman", goal: "time" },
];

export function isTri(t: RaceType): t is "half_ironman" | "ironman" {
  return t !== "marathon";
}

/** Peak long-session lengths (minutes) the plan builds toward. */
export const PEAK_LONG: Record<RaceType, Record<GoalType, { run: number; ride: number }>> = {
  marathon: { finish: { run: 150, ride: 0 }, time: { run: 165, ride: 0 } },
  half_ironman: { finish: { run: 100, ride: 165 }, time: { run: 105, ride: 180 } },
  ironman: { finish: { run: 140, ride: 300 }, time: { run: 150, ride: 330 } },
};

/** Largest week-to-week jump in a long session, in minutes. */
export const LONG_STEP = { run: 15, ride: 30 };
