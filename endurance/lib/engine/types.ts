// Core domain types for the plan engine. The engine is pure TypeScript with no
// React or browser dependencies, so it can be tested and tuned on its own.

export type RaceType = "marathon" | "half_ironman" | "ironman";
export type GoalType = "finish" | "time";
export type Experience = "new" | "some" | "experienced";
export type ZoneMethod = "rpe" | "hr" | "pace";
export type Discipline = "swim" | "bike" | "run";

/** ISO calendar date, YYYY-MM-DD, always in the user's local time. */
export type DateStr = string;

/** Monday = 0 ... Sunday = 6 */
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DayAvailability {
  /** Minutes the user can realistically train on this weekday. 0 = no training. */
  minutes: number;
  /** User flagged this as a day that can hold their long session. */
  longOk: boolean;
}

export interface Profile {
  name?: string;
  race: {
    type: RaceType;
    date: DateStr;
    goal: GoalType;
    goalTime?: string;
    name?: string;
  };
  fitness: {
    experience: Experience;
    /** Typical training hours per week over the last month. */
    weeklyHours: number;
    longestRunMin: number;
    longestRideMin: number;
    /** Minutes the user can swim without stopping (tri only). */
    swimContinuousMin: number;
    age?: number;
  };
  availability: DayAvailability[]; // length 7, Monday first
  noGo?: string;
  equipment: {
    poolDays: boolean[]; // length 7, Monday first
    treadmill: boolean;
    bikeTrainer: boolean;
    gym: boolean;
    openWater: boolean;
  };
  weakest: Discipline[];
  zones: {
    method: ZoneMethod;
    maxHr?: number;
  };
  createdAt: string;
}

export type Phase = "base" | "build" | "peak" | "taper" | "race" | "recovery";

export type SessionKind =
  | "long_run"
  | "easy_run"
  | "quality_run"
  | "long_ride"
  | "easy_ride"
  | "quality_ride"
  | "brick"
  | "swim_endurance"
  | "swim_technique"
  | "open_water"
  | "strength"
  | "mobility"
  | "shakeout"
  | "race";

export type Sport = "run" | "bike" | "swim" | "brick" | "strength" | "mobility" | "race";

/**
 * key: the sessions that drive adaptation for this race. Protected when life happens.
 * support: useful volume and skill work.
 * filler: nice to have. First to go when the week gets squeezed.
 */
export type Priority = "key" | "support" | "filler";

export type SessionStatus =
  | "planned"
  | "done"
  | "partial"
  | "skipped"
  /** Let go by the rescheduler to make room for a key session. Not counted against the user. */
  | "removed";

export interface SessionLog {
  actualMin: number;
  distanceKm?: number;
  rpe?: number;
  note?: string;
  loggedAt: string;
  /** Imported from Strava rather than tapped in. */
  source?: "strava";
  stravaId?: string;
}

export interface Session {
  id: string;
  date: DateStr;
  weekIndex: number;
  phase: Phase;
  kind: SessionKind;
  sport: Sport;
  priority: Priority;
  durationMin: number;
  /** Duration the generator originally planned, before any shortening. */
  plannedMin: number;
  /** Minutes intended above the easy zone. Drives the 80/20 check. */
  hardMin: number;
  /** Strength or mobility done on the same day as another session. */
  addOn?: boolean;
  status: SessionStatus;
  log?: SessionLog;
  /** User chose a shorter version today. */
  shortened?: boolean;
  /** User or readiness check converted it to an all-easy version. */
  easyOverride?: boolean;
  /** First week back after time off: no intensity. */
  reentry?: boolean;
  /** Brick only: minutes of running straight off the bike. */
  brickRunMin?: number;
  /** Rotates strength/mobility routines week to week. */
  variant?: number;
  movedFrom?: DateStr;
  /** Short system note shown on the card, e.g. why it was moved. */
  note?: string;
  /** Unplanned training (e.g. imported from Strava). Counts toward volume, never toward adherence. */
  extra?: boolean;
}

export interface WeekPlan {
  index: number;
  start: DateStr; // Monday
  phase: Phase;
  targetMin: number;
  isCutback: boolean;
  reentry?: boolean;
  /** Progress of the long session toward its peak length, 0..1. */
  longPct: number;
  /** Load weeks completed so far (caps long-session growth per week). */
  loadN: number;
  /** Multiplier on long-session length: cutbacks and taper shrink it. */
  longScale: number;
}

export type Verdict = "good" | "tight" | "unrealistic";

export interface Feasibility {
  verdict: Verdict;
  availableMin: number;
  neededMin: number;
  comfortableMin: number;
  weeksToRace: number;
  reasons: string[];
  /** Honest alternatives the user's time does support. */
  alternatives: string[];
}

export interface Plan {
  generation: number;
  generatedAt: string;
  startDate: DateStr;
  raceDate: DateStr;
  weeks: WeekPlan[];
  sessions: Session[];
  feasibility: Feasibility;
  rebuilds: { date: DateStr; reason: string }[];
}

export interface Checkin {
  date: DateStr;
  sleep: number; // 1-5, 5 = great
  energy: number; // 1-5, 5 = great
  soreness: number; // 1-5, 5 = very sore
  sick: "no" | "above_neck" | "below_neck";
}

/** Result of every reschedule operation: the new plan plus a plain-language message. */
export interface ChangeResult {
  plan: Plan;
  message: string;
}
