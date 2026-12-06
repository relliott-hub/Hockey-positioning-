import type { Profile } from "../engine/types";

export type Zone = "easy" | "steady" | "threshold" | "hard" | "strides";

const RPE: Record<Zone, string> = {
  easy: "RPE 3-4 out of 10. You can talk in full sentences.",
  steady: "RPE 5-6. Talking in short sentences; feels purposeful.",
  threshold: "RPE 7. Comfortably hard; a few words at a time. You could hold it for about an hour in a race.",
  hard: "RPE 8. Hard; a word or two at a time. Controlled, not all-out.",
  strides: "Quick and relaxed for about 20 seconds. Fast, but never a sprint.",
};

const HR_PCT: Record<Zone, [number, number] | null> = {
  easy: [0.65, 0.78],
  steady: [0.78, 0.85],
  threshold: [0.85, 0.9],
  hard: [0.9, 0.95],
  strides: null,
};

const PACE: Record<Zone, string> = {
  easy: "Conversational pace, roughly 60-90 sec/km slower than your 10K pace. Slower is fine.",
  steady: "Around your goal marathon pace (or goal race pace for triathlon).",
  threshold: "Roughly your 1-hour race pace, between 10K and half-marathon pace.",
  hard: "Around your 5K pace.",
  strides: "About mile pace, smooth and relaxed.",
};

/** One-line zone guidance in the user's chosen method, always with RPE as backup. */
export function zoneText(zone: Zone, p: Profile, sport: "run" | "bike" | "swim" = "run"): string {
  const method = p.zones.method;
  if (method === "hr" && HR_PCT[zone]) {
    const [lo, hi] = HR_PCT[zone]!;
    const range = p.zones.maxHr
      ? `${Math.round(lo * p.zones.maxHr)}-${Math.round(hi * p.zones.maxHr)} bpm`
      : `${Math.round(lo * 100)}-${Math.round(hi * 100)}% of max heart rate`;
    const lag = zone === "hard" ? " Heart rate lags on short reps, so go by feel for the first minute." : "";
    return `${range} (${RPE[zone].split(".")[0]}).${lag}`;
  }
  if (method === "pace" && sport === "run") return `${PACE[zone]} (${RPE[zone].split(".")[0]}).`;
  return RPE[zone];
}

export const ZONE_LABEL: Record<Zone, string> = {
  easy: "Easy",
  steady: "Steady",
  threshold: "Threshold",
  hard: "Hard",
  strides: "Strides",
};
