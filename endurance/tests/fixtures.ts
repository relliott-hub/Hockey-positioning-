import type { Profile } from "../lib/engine/types";

export function profile(over: Partial<Omit<Profile, "race">> & { race?: Partial<Profile["race"]> } = {}): Profile {
  const base: Profile = {
    race: { type: "marathon", date: "2027-05-02", goal: "finish" },
    fitness: { experience: "some", weeklyHours: 4, longestRunMin: 60, longestRideMin: 90, swimContinuousMin: 15, age: 41 },
    availability: [
      { minutes: 45, longOk: false },
      { minutes: 0, longOk: false },
      { minutes: 60, longOk: false },
      { minutes: 45, longOk: false },
      { minutes: 30, longOk: false },
      { minutes: 150, longOk: true },
      { minutes: 120, longOk: true },
    ],
    equipment: { poolDays: [true, false, false, true, false, false, false], treadmill: true, bikeTrainer: true, gym: false, openWater: true },
    weakest: ["swim"],
    zones: { method: "rpe" },
    createdAt: "2026-12-01T00:00:00Z",
  };
  return { ...base, ...over, race: { ...base.race, ...(over.race ?? {}) } } as Profile;
}

export const TODAY = "2026-12-09"; // a Wednesday
