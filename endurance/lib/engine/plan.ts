import { mondayOf } from "./dates";
import { assessFeasibility } from "./feasibility";
import { buildWeeks, type VolumeOptions } from "./periodization";
import { buildWeek } from "./weekBuilder";
import type { DateStr, Plan, Profile, Session } from "./types";

export interface GenerateOptions extends VolumeOptions {
  generation?: number;
}

/** Build a whole season from today through the recovery week after the race. */
export function generatePlan(p: Profile, today: DateStr, opts: GenerateOptions = {}): Plan {
  const generation = opts.generation ?? 1;
  const weeks = buildWeeks(p, today, opts);
  const sessions: Session[] = [];
  weeks.forEach((w) => {
    sessions.push(...buildWeek(p, w, { generation, fromDate: today }));
  });
  return {
    generation,
    generatedAt: new Date().toISOString(),
    startDate: mondayOf(today),
    raceDate: p.race.date,
    weeks,
    sessions,
    feasibility: assessFeasibility(p, today),
    rebuilds: [],
  };
}
