import type { Checkin, Session } from "./types";

export type Readiness = "green" | "amber" | "red" | "sick";

export interface ReadinessAdvice {
  level: Readiness;
  headline: string;
  detail: string;
  /** Suggested one-tap action for today's session. */
  action?: "make_easy" | "shorten" | "rest";
}

export function readinessScore(c: Checkin): number {
  return c.sleep + c.energy + (6 - c.soreness); // 3..15
}

export function adviseFromCheckin(c: Checkin, today: Session[]): ReadinessAdvice {
  const hardToday = today.some((s) => s.status === "planned" && s.hardMin > 0);
  if (c.sick === "below_neck") {
    return {
      level: "sick",
      headline: "Rest today.",
      detail: "With chest symptoms, fever or body aches, training makes things worse. Rest is the training today. The plan will handle it.",
      action: "rest",
    };
  }
  const score = readinessScore(c);
  if (c.sick === "above_neck" || score <= 7) {
    return {
      level: "red",
      headline: "Go easy, or rest.",
      detail:
        c.sick === "above_neck"
          ? "Head cold only? A short, easy session is usually fine if you feel up to it. If you feel worse after 10 minutes, stop."
          : "You're running low. A short easy session or a rest day will do more for your race than forcing it.",
      action: "shorten",
    };
  }
  if (score <= 10) {
    return {
      level: "amber",
      headline: hardToday ? "Consider keeping it easy." : "Good to go, gently.",
      detail: hardToday
        ? "You're a bit flat. Warm up and see how you feel. If the hard part feels off, switch to the easy version. That's a smart call, not a skipped workout."
        : "Today is already easy, which suits how you feel.",
      action: hardToday ? "make_easy" : undefined,
    };
  }
  return { level: "green", headline: "You're good to go.", detail: "Sleep, energy and legs all look fine. Enjoy it." };
}
