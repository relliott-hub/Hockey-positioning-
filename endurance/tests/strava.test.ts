import { describe, expect, it } from "vitest";
import { generatePlan } from "../lib/engine/plan";
import { adherence, sessionsInWeek, totalShowUps } from "../lib/engine/stats";
import { applyActivities, estimateFitness, mapActivity, type StravaActivity } from "../lib/strava/import";
import { profile } from "./fixtures";

// Shapes mirror real Strava data, including wearable-synced entries.
const raw: StravaActivity[] = [
  { id: 1, sport_type: "Run", start_date_local: "2026-10-11T08:43:19Z", moving_time: 20381, distance: 42740, name: "Marathon" },
  { id: 2, sport_type: "Run", start_date_local: "2026-09-27T10:44:56Z", moving_time: 8236, distance: 0, name: "Synced run, no GPS" },
  { id: 3, sport_type: "Workout", start_date_local: "2026-11-28T08:47:00Z", moving_time: 2219, distance: 0, name: "Kids' practice" },
  { id: 4, sport_type: "WeightTraining", start_date_local: "2026-12-02T20:03:00Z", moving_time: 1379, distance: 0, name: "Weights" },
  { id: 5, sport_type: "VirtualRide", start_date_local: "2026-12-05T12:09:20Z", moving_time: 2007, distance: 20140, name: "Indoor ride" },
];

describe("mapping", () => {
  it("uses moving time, keeps zero-distance runs, and doesn't guess at generic workouts", () => {
    const m = raw.map(mapActivity);
    expect(m[0]).toMatchObject({ date: "2026-10-11", sport: "run", minutes: 340, km: 42.74 });
    expect(m[1]).toMatchObject({ sport: "run", minutes: 137, km: undefined });
    expect(m[2].sport).toBe("other");
    expect(m[3].sport).toBe("strength");
    expect(m[4]).toMatchObject({ sport: "bike", minutes: 33 });
  });
});

describe("fitness estimate", () => {
  it("starts from the last 4 weeks, not an old race, and says so", () => {
    const f = estimateFitness(raw.map(mapActivity), "2026-12-06");
    expect(f.weeklyHours).toBeLessThanOrEqual(0.5);
    expect(f.longestRunMin).toBe(0);
    expect(f.longestRideMin).toBe(33);
    expect(f.notes.join(" ")).toMatch(/weeks ago/);
    expect(f.notes.join(" ")).toMatch(/left out/);
  });
});

describe("applying activities to the plan", () => {
  const p = profile();
  const plan = generatePlan(p, "2026-12-14");
  const week = sessionsInWeek(plan, "2026-12-14");
  const longRun = week.find((s) => s.kind === "long_run")!;
  const strength = week.find((s) => s.kind === "strength")!;

  it("marks the matching planned session done and records Strava as the source", () => {
    const acts = [
      { id: "a", date: longRun.date, sport: "run" as const, minutes: longRun.durationMin + 5, km: 10, name: "Long run" },
      { id: "b", date: strength.date, sport: "strength" as const, minutes: 22, name: "Weights" },
    ];
    const r = applyActivities(plan, acts, [], "2026-12-21");
    expect(r.matched).toBe(2);
    const s = r.plan.sessions.find((x) => x.id === longRun.id)!;
    expect(s.status).toBe("done");
    expect(s.log).toMatchObject({ source: "strava", stravaId: "a", distanceKm: 10 });
  });

  it("calls a much shorter activity partly done", () => {
    const r = applyActivities(plan, [{ id: "c", date: longRun.date, sport: "run", minutes: 15, name: "Short" }], [], "2026-12-21");
    expect(r.plan.sessions.find((x) => x.id === longRun.id)!.status).toBe("partial");
  });

  it("credits a sport swap on a planned day as partly done, with a note", () => {
    const easyRunDay = week.find((s) => s.kind === "easy_run")!;
    const r = applyActivities(plan, [{ id: "s", date: easyRunDay.date, sport: "bike", minutes: 40, name: "Ride instead" }], [], "2026-12-21");
    const s = r.plan.sessions.find((x) => x.id === easyRunDay.id)!;
    expect(s.status).toBe("partial");
    expect(s.note).toMatch(/Swapped for a 40 min ride/);
    expect(r.extras).toBe(0);
  });

  it("adds unplanned training as extra: counts as showing up, never touches adherence", () => {
    const restDay = "2026-12-15"; // Tuesday is a rest day in the fixture
    const before = adherence(sessionsInWeek(plan, "2026-12-14"), "2026-12-21");
    const r = applyActivities(plan, [{ id: "d", date: restDay, sport: "bike", minutes: 40, name: "Bonus ride" }], [], "2026-12-21");
    expect(r.extras).toBe(1);
    const after = adherence(sessionsInWeek(r.plan, "2026-12-14"), "2026-12-21");
    expect(after.planned).toBe(before.planned);
    expect(totalShowUps(r.plan)).toBe(1);
  });

  it("ignores training from before the plan began", () => {
    const mid = generatePlan(p, "2026-12-16"); // plan made on a Wednesday
    const r = applyActivities(mid, [{ id: "h", date: "2026-12-14", sport: "run", minutes: 40, name: "Before signup" }], [], "2026-12-21");
    expect(r.extras + r.matched).toBe(0);
  });

  it("ignores generic workouts, future activities and anything already imported", () => {
    const acts = [
      { id: "e", date: "2026-12-15", sport: "other" as const, minutes: 40, name: "Workout" },
      { id: "f", date: "2027-01-30", sport: "run" as const, minutes: 40, name: "Future" },
      { id: "g", date: longRun.date, sport: "run" as const, minutes: 60, name: "Dup" },
    ];
    const r = applyActivities(plan, acts, ["g"], "2026-12-21");
    expect(r.matched + r.extras).toBe(0);
    expect(r.ignored).toBe(2);
    expect(r.importedIds).toEqual([]);
  });
});
