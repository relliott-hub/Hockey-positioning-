import { addDays, daysBetween, fmtMin, mondayOf } from "./dates";
import { AMBITION_ORDER, MIN_WEEKS, RACE_LABEL, TARGETS } from "./raceConfig";
import type { DateStr, Feasibility, GoalType, Profile, RaceType, Verdict } from "./types";

const GOAL_LABEL: Record<GoalType, string> = { finish: "finish strong", time: "chase a time goal" };

export function availableMinutes(p: Profile): number {
  return p.availability.reduce((s, d) => s + d.minutes, 0);
}

function sortedDays(p: Profile): number[] {
  return p.availability.map((d) => d.minutes).sort((a, b) => b - a);
}

export function weeksUntil(today: DateStr, race: DateStr): number {
  return Math.floor(daysBetween(mondayOf(today), race) / 7) + 1;
}

interface Check {
  verdict: Verdict;
  reasons: string[];
}

function check(p: Profile, type: RaceType, goal: GoalType, today: DateStr): Check {
  const t = TARGETS[type][goal];
  const avail = availableMinutes(p);
  const days = sortedDays(p);
  const trainingDays = days.filter((m) => m >= 20).length;
  const weeks = weeksUntil(today, p.race.date);
  const minWeeks = MIN_WEEKS[type][p.fitness.experience];
  const reasons: string[] = [];
  let worst: Verdict = "good";
  const bump = (v: Verdict) => {
    if (v === "unrealistic" || (v === "tight" && worst === "good")) worst = v;
  };

  if (avail < t.minPeakHours * 60) {
    bump("unrealistic");
    reasons.push(
      `You have ${fmtMin(avail)} a week. To ${GOAL_LABEL[goal]} at a ${RACE_LABEL[type].toLowerCase()}, the realistic floor is about ${t.minPeakHours} hours in your biggest weeks.`,
    );
  } else if (avail < t.comfortablePeakHours * 60) {
    bump("tight");
    reasons.push(
      `${fmtMin(avail)} a week is workable but lean. The plan will be built on the minimum effective dose, so the key sessions really matter.`,
    );
  }

  if (days[0] < t.minLongDayMin) {
    bump(days[0] < t.minLongDayMin * 0.75 ? "unrealistic" : "tight");
    reasons.push(
      `Your longest training window is ${fmtMin(days[0])}. This race needs at least one ${fmtMin(t.minLongDayMin)} slot for the long session, at least every other week.`,
    );
  }
  if (t.minSecondLongMin > 0 && (days[1] ?? 0) < t.minSecondLongMin) {
    bump("tight");
    reasons.push(
      `Triathlon needs a second longer window (about ${fmtMin(t.minSecondLongMin)}) for the long run, separate from the long ride.`,
    );
  }
  if (trainingDays < t.minDays) {
    bump(trainingDays < t.minDays - 1 ? "unrealistic" : "tight");
    reasons.push(`You have ${trainingDays} training days. This goal works best with ${t.minDays} or more, even if some are short.`);
  }
  if (weeks < Math.ceil(minWeeks * 0.6)) {
    bump("unrealistic");
    reasons.push(`${weeks} weeks to race day is short for your experience level. A safer build is ${minWeeks}+ weeks.`);
  } else if (weeks < minWeeks) {
    bump("tight");
    reasons.push(`${weeks} weeks is on the short side. A comfortable build is ${minWeeks} weeks, so the plan skips some base work.`);
  }

  if (p.fitness.weeklyHours < 1.5) {
    // Informational only: starting low is fine, the ramp handles it.
    reasons.push("You're starting from very little recent endurance training. The first weeks are deliberately gentle and build about 7% a week from there.");
  }

  if (type !== "marathon") {
    const poolDays = p.equipment.poolDays.filter(Boolean).length;
    if (poolDays === 0) {
      bump("tight");
      reasons.push("No pool days are set. Swim fitness is hard to build without at least 2 swims a week.");
    } else if (poolDays === 1) {
      reasons.push("Only one pool day. That's enough to keep swim technique, but a second swim would help.");
    }
  }
  return { verdict: worst, reasons };
}

export function assessFeasibility(p: Profile, today: DateStr): Feasibility {
  const { type, goal } = p.race;
  const t = TARGETS[type][goal];
  const main = check(p, type, goal, today);
  const alternatives: string[] = [];

  if (main.verdict !== "good") {
    const idx = AMBITION_ORDER.findIndex((a) => a.type === type && a.goal === goal);
    // Look for the most ambitious lower option this schedule supports.
    for (let i = idx - 1; i >= 0; i--) {
      const alt = AMBITION_ORDER[i];
      const c = check(p, alt.type, alt.goal, today);
      if (c.verdict === "good") {
        alternatives.push(`Your current week fully supports: ${RACE_LABEL[alt.type]}, ${GOAL_LABEL[alt.goal]}.`);
        break;
      }
    }
    if (goal === "time" && check(p, type, "finish", today).verdict !== "unrealistic") {
      alternatives.push(`Keep the ${RACE_LABEL[type].toLowerCase()} but aim to finish strong rather than for a time.`);
    }
    const minWeeks = MIN_WEEKS[type][p.fitness.experience];
    const weeks = weeksUntil(today, p.race.date);
    if (weeks < minWeeks) {
      const later = addDays(mondayOf(today), (minWeeks - 1) * 7 + 6);
      alternatives.push(`Or pick a race on or after ${later} to get a full ${minWeeks}-week build.`);
    }
    const avail = availableMinutes(p);
    if (avail < t.comfortablePeakHours * 60) {
      const extra = Math.round(t.comfortablePeakHours * 60 - avail);
      alternatives.push(`Or find about ${fmtMin(extra)} more a week in your biggest training weeks.`);
    }
  }

  return {
    verdict: main.verdict,
    availableMin: availableMinutes(p),
    neededMin: t.minPeakHours * 60,
    comfortableMin: t.comfortablePeakHours * 60,
    weeksToRace: weeksUntil(today, p.race.date),
    reasons: main.reasons,
    alternatives,
  };
}
