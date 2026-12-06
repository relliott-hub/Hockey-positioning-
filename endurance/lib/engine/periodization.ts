import { addDays, mondayOf } from "./dates";
import { availableMinutes, weeksUntil } from "./feasibility";
import { PEAK_WEEKS, TAPER_WEEKS, TARGETS } from "./raceConfig";
import type { DateStr, Phase, Profile, WeekPlan } from "./types";

// Periodization rules (tunable):
// - Season = base -> build -> peak -> taper -> race week -> recovery week.
// - Load weeks grow ~7% (never more than 10%) on the last load week.
// - Every 4th week is a cutback (every 3rd for athletes 45+), at ~70% volume.
// - Taper cuts volume ~40-60% over about 2 weeks while keeping some intensity
//   (Bosquet et al. 2007 meta-analysis).

export const RAMP = 0.07;
/** Hard ceiling, checked in tests. */
export const MAX_RAMP = 0.1;
export const CUTBACK_FACTOR = 0.7;

export function phaseLayout(totalWeeks: number, raceType: Profile["race"]["type"]): Phase[] {
  // totalWeeks counts from this week through race week (inclusive).
  const phases: Phase[] = [];
  let taper = TAPER_WEEKS[raceType];
  let peak = PEAK_WEEKS[raceType];
  let pre = totalWeeks - 1 - taper - peak; // weeks left for base + build
  if (pre < 0) {
    // Very short runway: shrink peak first, then taper, never below 1 taper week.
    const deficit = -pre;
    const cutPeak = Math.min(peak, deficit);
    peak -= cutPeak;
    pre += cutPeak;
    if (pre < 0) {
      const cutTaper = Math.min(taper - 1, -pre);
      taper -= cutTaper;
      pre += cutTaper;
    }
    pre = Math.max(0, pre);
  }
  // Base shrinks first when time is short; build keeps up to ~45% of the pre-peak block.
  const build = pre <= 3 ? pre : Math.round(pre * 0.45);
  const base = pre - build;
  for (let i = 0; i < base; i++) phases.push("base");
  for (let i = 0; i < build; i++) phases.push("build");
  for (let i = 0; i < peak; i++) phases.push("peak");
  for (let i = 0; i < taper; i++) phases.push("taper");
  // Trim in case of a 1-week plan, then add race week.
  while (phases.length > totalWeeks - 1) phases.shift();
  phases.push("race");
  return phases;
}

export interface VolumeOptions {
  /** Override the starting weekly minutes (used when rebuilding after time off). */
  startMin?: number;
  /** First week is a gentle re-entry week. */
  reentry?: boolean;
}

export function buildWeeks(p: Profile, today: DateStr, opts: VolumeOptions = {}): WeekPlan[] {
  const total = Math.max(1, weeksUntil(today, p.race.date));
  const phases = phaseLayout(total, p.race.type);
  const avail = availableMinutes(p);
  const t = TARGETS[p.race.type][p.race.goal];
  const peakMin = Math.min(avail, t.comfortablePeakHours * 60);
  // Starting point: what the user does now, with a modest floor so a plan
  // exists at all. Starting from near zero is fine; the ramp does the work.
  const floor = { marathon: 120, half_ironman: 150, ironman: 180 }[p.race.type];
  const recent = Math.max(floor, p.fitness.weeklyHours * 60);
  const start = Math.min(opts.startMin ?? recent, peakMin);
  const cutbackEvery = (p.fitness.age ?? 0) >= 45 ? 3 : 4;
  const phaseCap: Record<Phase, number> = {
    base: 0.8,
    build: 0.92,
    peak: 1,
    taper: 1,
    race: 1,
    recovery: 1,
  };

  const weeks: WeekPlan[] = [];
  const monday = mondayOf(today);
  let lastLoad = start;
  let sinceCutback = 0;
  // Taper is anchored to the biggest load week reached.
  let biggest = start;
  let taperIdx = 0;
  const taperFactors = phases.filter((x) => x === "taper").length === 1 ? [0.65] : [0.75, 0.55];

  phases.forEach((phase, i) => {
    const wk: WeekPlan = {
      index: i,
      start: addDays(monday, i * 7),
      phase,
      targetMin: 0,
      isCutback: false,
      longPct: 0,
      loadN: 0,
      longScale: 1,
    };
    if (phase === "taper") {
      wk.targetMin = biggest * taperFactors[Math.min(taperIdx++, taperFactors.length - 1)];
    } else if (phase === "race") {
      // Race week: light sessions; the race itself is added separately.
      wk.targetMin = biggest * 0.3;
    } else if (i === 0) {
      wk.targetMin = start * (opts.reentry ? 0.9 : 1);
      wk.reentry = opts.reentry;
      sinceCutback = 1;
    } else if (sinceCutback >= cutbackEvery - 1 && phase !== "peak") {
      wk.isCutback = true;
      wk.targetMin = lastLoad * CUTBACK_FACTOR;
      sinceCutback = 0;
    } else {
      const cap = peakMin * phaseCap[phase];
      // Grow ~7% toward the phase cap. If already at or above it, hold steady
      // rather than dropping volume just because a phase label changed.
      wk.targetMin = lastLoad >= cap ? lastLoad : Math.min(lastLoad * (1 + RAMP), cap);
      lastLoad = wk.targetMin;
      sinceCutback++;
    }
    if (!wk.isCutback && phase !== "taper" && phase !== "race") biggest = Math.max(biggest, wk.targetMin);
    wk.targetMin = Math.round(wk.targetMin / 5) * 5;
    weeks.push(wk);
  });

  // Recovery week after the race.
  weeks.push({
    index: weeks.length,
    start: addDays(monday, weeks.length * 7),
    phase: "recovery",
    targetMin: Math.round((biggest * 0.3) / 5) * 5,
    isCutback: false,
    longPct: 0,
    loadN: 0,
    longScale: 0,
  });

  // Long-session progression: grows evenly over base/build load weeks and
  // reaches its peak length in the peak block. Cutbacks shorten it ~30%; the
  // taper shortens it further.
  const loadWeeks = weeks.filter((w) => (w.phase === "base" || w.phase === "build") && !w.isCutback).length;
  let k = 0;
  let taperN = 0;
  for (const w of weeks) {
    if (w.phase === "base" || w.phase === "build") {
      if (!w.isCutback) k++;
      w.loadN = k;
      w.longPct = loadWeeks > 0 ? Math.min(1, k / (loadWeeks + 1)) : 1;
      w.longScale = w.isCutback ? CUTBACK_FACTOR : 1;
    } else if (w.phase === "peak") {
      k++;
      w.loadN = k;
      w.longPct = 1;
    } else if (w.phase === "taper") {
      w.loadN = k;
      w.longPct = 1;
      w.longScale = taperFactors.length === 1 ? 0.6 : [0.7, 0.45][Math.min(taperN, 1)];
      taperN++;
    } else {
      w.longScale = 0;
    }
  }
  return weeks;
}
