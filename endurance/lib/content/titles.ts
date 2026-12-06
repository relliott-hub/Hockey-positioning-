import type { Session } from "../engine/types";

type TitleInput = Pick<Session, "kind" | "phase"> & Partial<Pick<Session, "easyOverride" | "reentry" | "variant">>;

export const MOBILITY_FOCUS = ["Hips & glutes", "Calves, ankles & feet", "Outer hip & IT band", "Shoulders & upper back"];

export function mobilityFocus(variant: number | undefined, tri: boolean): string {
  const list = tri ? MOBILITY_FOCUS : MOBILITY_FOCUS.slice(0, 3);
  return list[(variant ?? 0) % list.length];
}

export function sessionTitle(s: TitleInput): string {
  const easy = s.easyOverride || s.reentry;
  switch (s.kind) {
    case "long_run":
      return "Long run";
    case "easy_run":
      return "Easy run";
    case "shakeout":
      return "Shakeout run";
    case "quality_run":
      if (easy) return "Easy run";
      return { base: "Easy run + strides", build: "Threshold run", peak: "Race-pace run", taper: "Sharpener run", race: "Race-week sharpener", recovery: "Easy run" }[s.phase];
    case "long_ride":
      return "Long ride";
    case "easy_ride":
      return "Easy ride";
    case "quality_ride":
      if (easy) return "Easy ride";
      return { base: "Tempo ride", build: "Threshold ride", peak: "Race-effort ride", taper: "Sharpener ride", race: "Race-week openers", recovery: "Easy ride" }[s.phase];
    case "brick":
      return "Brick: ride + run";
    case "swim_endurance":
      return "Endurance swim";
    case "swim_technique":
      return "Technique swim";
    case "open_water":
      return "Open-water swim";
    case "strength":
      return `Strength ${(s.variant ?? 0) % 2 === 0 ? "A" : "B"}`;
    case "mobility":
      return "Mobility";
    case "race":
      return "Race day";
  }
}
