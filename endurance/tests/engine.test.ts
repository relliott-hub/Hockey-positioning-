import { describe, expect, it } from "vitest";
import { addDays, dayIndex, mondayOf } from "../lib/engine/dates";
import { assessFeasibility } from "../lib/engine/feasibility";
import { generatePlan } from "../lib/engine/plan";
import { MAX_RAMP } from "../lib/engine/periodization";
import {
  logSession,
  moveSession,
  rebuildFromToday,
  shortenSession,
  skipSession,
  todayWentSideways,
} from "../lib/engine/reschedule";
import { adherence, intensitySplit, sessionsInWeek, weekStreak } from "../lib/engine/stats";
import { describeSession } from "../lib/content/workouts";
import type { Plan, Profile } from "../lib/engine/types";
import { profile, TODAY } from "./fixtures";

const tri = (over: Partial<Profile["race"]> = {}) =>
  profile({ race: { type: "half_ironman", date: "2027-07-11", goal: "finish", ...over } });
const ironman = () =>
  profile({
    race: { type: "ironman", date: "2027-08-29", goal: "finish" },
    fitness: { experience: "some", weeklyHours: 7, longestRunMin: 75, longestRideMin: 150, swimContinuousMin: 20, age: 38 },
    availability: [
      { minutes: 60, longOk: false },
      { minutes: 75, longOk: false },
      { minutes: 60, longOk: false },
      { minutes: 90, longOk: false },
      { minutes: 45, longOk: false },
      { minutes: 330, longOk: true },
      { minutes: 180, longOk: true },
    ],
    equipment: { poolDays: [true, false, true, false, true, false, false], treadmill: true, bikeTrainer: true, gym: true, openWater: true },
  });

const PROFILES: [string, Profile][] = [
  ["marathon", profile()],
  ["marathon time goal", profile({ race: { goal: "time" }, availability: profile().availability.map((d) => ({ ...d, minutes: d.minutes ? d.minutes + 15 : 0 })) })],
  ["70.3", tri()],
  ["ironman", ironman()],
];

function weekTotals(plan: Plan) {
  return plan.weeks.map((w) => ({ w, sessions: sessionsInWeek(plan, w.start) }));
}

describe.each(PROFILES)("plan generation: %s", (_name, p) => {
  const plan = generatePlan(p, TODAY);

  it("never schedules more than the user has on any day (race day excepted)", () => {
    const byDay = new Map<string, number>();
    for (const s of plan.sessions) if (s.kind !== "race") byDay.set(s.date, (byDay.get(s.date) ?? 0) + s.durationMin);
    for (const [date, min] of byDay) expect(min, date).toBeLessThanOrEqual(p.availability[dayIndex(date)].minutes);
  });

  it("never schedules on days marked as no training", () => {
    for (const s of plan.sessions) if (s.kind !== "race") expect(p.availability[dayIndex(s.date)].minutes).toBeGreaterThan(0);
  });

  it("keeps hard minutes at or under 20% every week (80/20)", () => {
    for (const { w, sessions } of weekTotals(plan)) {
      expect(intensitySplit(sessions).hardPct, `week ${w.index}`).toBeLessThanOrEqual(20);
    }
  });

  it("grows load-week targets by at most 10% and includes cutback weeks", () => {
    const load = plan.weeks.filter((w) => !w.isCutback && (w.phase === "base" || w.phase === "build" || w.phase === "peak"));
    for (let i = 1; i < load.length; i++) {
      expect(load[i].targetMin).toBeLessThanOrEqual(Math.ceil(load[i - 1].targetMin * (1 + MAX_RAMP)) + 5);
    }
    if (plan.weeks.length > 8) expect(plan.weeks.some((w) => w.isCutback)).toBe(true);
  });

  it("orders phases base -> build -> peak -> taper -> race -> recovery and puts the race on race day", () => {
    const order = ["base", "build", "peak", "taper", "race", "recovery"];
    const idx = plan.weeks.map((w) => order.indexOf(w.phase));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    const race = plan.sessions.filter((s) => s.kind === "race");
    expect(race).toHaveLength(1);
    expect(race[0].date).toBe(p.race.date);
  });

  it("long sessions grow by no more than 15 min (run) / 30 min (ride) between load weeks", () => {
    for (const kind of ["long_run", "long_ride"] as const) {
      const longs = plan.weeks
        .filter((w) => !w.isCutback && (w.phase === "base" || w.phase === "build" || w.phase === "peak"))
        .map((w) => sessionsInWeek(plan, w.start).find((s) => s.kind === kind || (kind === "long_ride" && s.kind === "brick")))
        .filter(Boolean)
        .map((s) => (s!.kind === "brick" ? s!.durationMin - (s!.brickRunMin ?? 0) : s!.durationMin));
      for (let i = 1; i < longs.length; i++) expect(longs[i] - longs[i - 1]).toBeLessThanOrEqual(kind === "long_run" ? 15 : 30);
    }
  });

  it("includes strength in base/build weeks and every session has a why note", () => {
    for (const w of plan.weeks.filter((w) => w.phase === "base" || w.phase === "build").slice(1)) {
      expect(sessionsInWeek(plan, w.start).some((s) => s.kind === "strength"), `week ${w.index}`).toBe(true);
    }
    for (const s of plan.sessions) {
      const c = describeSession(s, p);
      expect(c.why.length, s.kind).toBeGreaterThan(40);
      expect(c.steps.length, s.kind).toBeGreaterThan(0);
    }
  });

  it("alternates strength A and B within a week", () => {
    for (const w of plan.weeks) {
      const v = sessionsInWeek(plan, w.start).filter((s) => s.kind === "strength").map((s) => (s.variant ?? 0) % 2);
      expect(new Set(v).size, `week ${w.index}`).toBe(v.length);
    }
  });

  it("does not schedule anything before today", () => {
    expect(plan.sessions.every((s) => s.date >= TODAY)).toBe(true);
  });
});

describe("triathlon specifics", () => {
  it("puts swims only on pool days (open water excepted) and bricks only in build/peak", () => {
    const p = tri();
    const plan = generatePlan(p, TODAY);
    for (const s of plan.sessions) {
      if (s.sport === "swim" && s.kind !== "open_water") expect(p.equipment.poolDays[dayIndex(s.date)]).toBe(true);
      if (s.kind === "brick") expect(["build", "peak"]).toContain(s.phase);
    }
    expect(plan.sessions.some((s) => s.kind === "brick")).toBe(true);
  });
});

describe("feasibility honesty", () => {
  it("calls an Ironman on 5 hours a week unrealistic and offers what the time does support", () => {
    const p = profile({ race: { type: "ironman", date: "2027-09-05", goal: "finish" } });
    const f = assessFeasibility(p, TODAY);
    expect(f.verdict).toBe("unrealistic");
    expect(f.alternatives.join(" ")).toMatch(/Marathon|70\.3/);
  });

  it("is happy with a marathon finish on the default week", () => {
    expect(assessFeasibility(profile(), TODAY).verdict).toBe("good");
  });

  it("flags a race that's too close", () => {
    const f = assessFeasibility(profile({ race: { date: addDays(TODAY, 30) } }), TODAY);
    expect(f.verdict).toBe("unrealistic");
  });
});

describe("rescheduling", () => {
  const p = profile();
  const plan = generatePlan(p, "2026-12-14"); // Monday
  const week = sessionsInWeek(plan, "2026-12-14");
  const total = (ss: { durationMin: number; status: string }[]) => ss.filter((s) => s.status !== "removed" && s.status !== "skipped").reduce((a, s) => a + s.durationMin, 0);

  it("moves a skipped key session into a lower-priority slot, never stacking volume", () => {
    const long = week.find((s) => s.kind === "long_run")!;
    const r = skipSession(plan, p, long.id, long.date);
    const after = sessionsInWeek(r.plan, "2026-12-14");
    const moved = after.find((s) => s.id === long.id)!;
    expect(moved.date).not.toBe(long.date);
    expect(moved.status).toBe("planned");
    expect(total(after)).toBeLessThanOrEqual(total(week));
    for (const s of after) {
      const before = week.find((x) => x.id === s.id)!;
      expect(s.durationMin).toBeLessThanOrEqual(before.durationMin);
    }
    expect(r.message).toMatch(/Moved/);
  });

  it("just lets a filler session go, adding nothing anywhere else", () => {
    const easy = week.find((s) => s.priority !== "key" && (s.sport === "run" || s.sport === "mobility"))!;
    const r = skipSession(plan, p, easy.id, easy.date);
    const after = sessionsInWeek(r.plan, "2026-12-14");
    expect(after.find((s) => s.id === easy.id)!.status).toBe("skipped");
    for (const s of after.filter((s) => s.id !== easy.id)) {
      const b = week.find((x) => x.id === s.id)!;
      expect(s.date).toBe(b.date);
      expect(s.durationMin).toBe(b.durationMin);
    }
  });

  it("'today went sideways' clears today and never adds minutes", () => {
    const day = week.find((s) => s.kind === "quality_run")!.date;
    const r = todayWentSideways(plan, p, day);
    const after = sessionsInWeek(r.plan, "2026-12-14");
    expect(after.filter((s) => s.date === day && s.status === "planned")).toHaveLength(0);
    expect(total(after)).toBeLessThanOrEqual(total(week));
  });

  it("'I only have 30 minutes' keeps intensity on a quality day and caps the session", () => {
    const q = week.find((s) => s.kind === "quality_run")!;
    const r = shortenSession(plan, p, q.id, 30);
    const s = r.plan.sessions.find((x) => x.id === q.id)!;
    expect(s.durationMin).toBe(30);
    expect(s.shortened).toBe(true);
    expect(s.hardMin).toBeLessThanOrEqual(q.hardMin);
  });

  it("moving onto a day with a key session swaps them", () => {
    const q = week.find((s) => s.kind === "quality_run")!;
    const long = week.find((s) => s.kind === "long_run")!;
    const r = moveSession(plan, p, q.id, long.date);
    expect(r.plan.sessions.find((x) => x.id === long.id)!.date).toBe(q.date);
  });
});

describe("rebuild after time off", () => {
  it("keeps history honest, eases back in, and doesn't restart from zero", () => {
    const p = profile();
    let plan = generatePlan(p, "2026-12-14");
    // Two weeks of training logged, then 9 days off.
    for (const s of plan.sessions.filter((s) => s.date < "2026-12-28")) plan = logSession(plan, s.id, "done", {});
    const today = "2027-01-06";
    const r = rebuildFromToday(plan, p, today, "Sick kids", 9);
    const past = r.plan.sessions.filter((s) => s.date < today);
    expect(past.filter((s) => s.date >= "2026-12-28").every((s) => s.status === "skipped")).toBe(true);
    expect(past.filter((s) => s.date < "2026-12-28").every((s) => s.status === "done")).toBe(true);
    const firstWeek = r.plan.weeks.find((w) => w.start === mondayOf(today))!;
    expect(firstWeek.reentry).toBe(true);
    expect(sessionsInWeek(r.plan, firstWeek.start).every((s) => s.hardMin === 0)).toBe(true);
    expect(firstWeek.targetMin).toBeGreaterThan(120);
    expect(r.plan.sessions.filter((s) => s.kind === "race")).toHaveLength(1);
  });
});

describe("stats", () => {
  it("doesn't count removed sessions against the user and counts the streak in weeks", () => {
    const p = profile();
    let plan = generatePlan(p, "2026-12-14");
    const w1 = sessionsInWeek(plan, "2026-12-14");
    for (const s of w1.slice(0, 3)) plan = logSession(plan, s.id, "done", {});
    const long = w1.find((s) => s.kind === "long_run")!;
    plan = skipSession(plan, p, long.id, long.date).plan;
    const a = adherence(sessionsInWeek(plan, "2026-12-14"), "2026-12-21");
    expect(a.planned).toBe(sessionsInWeek(plan, "2026-12-14").filter((s) => s.status !== "removed").length);
    expect(weekStreak(plan, "2026-12-21")).toBe(1);
  });
});
