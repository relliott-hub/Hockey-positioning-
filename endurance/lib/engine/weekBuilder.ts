import { addDays, dayIndex } from "./dates";
import { LONG_RIDE_CAP, LONG_RUN_CAP, LONG_STEP, PEAK_LONG, TRI_SPLIT, isTri } from "./raceConfig";
import type { DateStr, Discipline, Phase, Priority, Profile, Session, SessionKind, Sport, WeekPlan } from "./types";

// Turns one week's target minutes into concrete sessions placed on the days the
// user actually has. Key sessions are placed first, on the days that suit them;
// filler only gets what is left. One endurance session per day by default.

export const SPORT_OF: Record<SessionKind, Sport> = {
  long_run: "run",
  easy_run: "run",
  quality_run: "run",
  shakeout: "run",
  long_ride: "bike",
  easy_ride: "bike",
  quality_ride: "bike",
  brick: "brick",
  swim_endurance: "swim",
  swim_technique: "swim",
  open_water: "swim",
  strength: "strength",
  mobility: "mobility",
  race: "race",
};

export const HARD_KINDS: SessionKind[] = ["quality_run", "quality_ride", "long_run", "long_ride", "brick"];
export const ENDURANCE_SPORTS: Sport[] = ["run", "bike", "swim", "brick"];

/** Minimum useful duration per kind; below this a session is not worth placing. */
export const MIN_DURATION: Record<SessionKind, number> = {
  long_run: 30,
  easy_run: 20,
  quality_run: 30,
  shakeout: 15,
  long_ride: 45,
  easy_ride: 30,
  quality_ride: 40,
  brick: 60,
  swim_endurance: 30,
  swim_technique: 25,
  open_water: 30,
  strength: 15,
  mobility: 10,
  race: 0,
};

const MAX_DURATION: Partial<Record<SessionKind, number>> = {
  easy_run: 70,
  quality_run: 75,
  easy_ride: 120,
  quality_ride: 90,
  swim_endurance: 75,
  swim_technique: 60,
  open_water: 60,
};

const RACE_DURATION: Record<Profile["race"]["type"], number> = {
  marathon: 270,
  half_ironman: 390,
  ironman: 840,
};

interface Draft {
  kind: SessionKind;
  priority: Priority;
  desired: number;
  min: number;
  max: number;
  brickRunMin?: number;
}

interface Slot {
  date: DateStr;
  capacity: number;
  longOk: boolean;
  pool: boolean;
  sessions: { draft: Draft; minutes: number }[];
}

const free = (s: Slot) => s.capacity - s.sessions.reduce((a, x) => a + x.minutes, 0);
const enduranceCount = (s: Slot) => s.sessions.filter((x) => ENDURANCE_SPORTS.includes(SPORT_OF[x.draft.kind])).length;
const isHardDraft = (d: Draft) => ["quality_run", "quality_ride", "long_run", "long_ride", "brick"].includes(d.kind);
const isLong = (k: SessionKind) => k === "long_run" || k === "long_ride" || k === "brick";
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round5 = (v: number) => Math.round(v / 5) * 5;

export function hardMinutesFor(kind: SessionKind, phase: Phase, duration: number, p: Profile, reentry = false): number {
  if (reentry || phase === "recovery") return 0;
  const time = p.race.goal === "time";
  switch (kind) {
    case "quality_run":
      if (phase === "base") return 3; // strides
      if (phase === "race") return 6;
      if (phase === "taper") return Math.min(15, round5(duration * 0.2));
      return Math.min(phase === "peak" ? 30 : 25, round5(duration * (phase === "peak" ? 0.35 : 0.3)));
    case "quality_ride":
      if (phase === "base") return Math.min(15, round5(duration * 0.15));
      if (phase === "race") return 6;
      if (phase === "taper") return Math.min(15, round5(duration * 0.2));
      return Math.min(35, round5(duration * 0.35));
    case "long_run":
      // Time-goal marathoners finish some peak long runs at goal pace.
      if (p.race.type === "marathon" && time && (phase === "peak" || phase === "build")) {
        return Math.min(phase === "peak" ? 40 : 20, round5(duration * 0.2));
      }
      return 0;
    case "brick":
      return time && (phase === "build" || phase === "peak") ? 10 : 0;
    case "swim_endurance":
      return phase === "build" || phase === "peak" ? Math.min(15, round5(duration * 0.2)) : 0;
    default:
      return 0;
  }
}

function triSplit(p: Profile) {
  const base = { ...TRI_SPLIT[p.race.type as "half_ironman" | "ironman"] };
  for (const w of p.weakest) {
    const donor: Discipline = w !== "bike" && !p.weakest.includes("bike") ? "bike" : w !== "run" && !p.weakest.includes("run") ? "run" : "swim";
    if (donor === w) continue;
    base[w] += 0.05;
    base[donor] -= 0.05;
  }
  return base;
}

/**
 * Long-session length for this week: grows evenly from the user's current
 * longest session toward the race's peak length, never more than LONG_STEP a
 * week, then scaled down in cutback and taper weeks.
 */
export function longMinutes(startMin: number, peakMin: number, week: WeekPlan, step: number): number {
  const start = Math.min(startMin, peakMin);
  const byCurve = start + (peakMin - start) * week.longPct;
  const byStep = start + step * week.loadN;
  return round5(Math.min(byCurve, byStep, peakMin) * week.longScale);
}

function enduranceDrafts(p: Profile, week: WeekPlan, endurMin: number, maxDay: number): { drafts: Draft[]; budget: number } {
  const phase = week.phase;
  const drafts: Draft[] = [];
  const add = (kind: SessionKind, priority: Priority, desired: number, max = MAX_DURATION[kind] ?? 999, extra: Partial<Draft> = {}) =>
    drafts.push({ kind, priority, desired: round5(desired), min: MIN_DURATION[kind], max, ...extra });
  const peak = PEAK_LONG[p.race.type][p.race.goal];

  if (p.race.type === "marathon") {
    const cap = Math.min(LONG_RUN_CAP.marathon, maxDay);
    const long = Math.max(30, longMinutes(Math.max(30, p.fitness.longestRunMin), Math.min(peak.run, cap), week, LONG_STEP.run));
    add("long_run", "key", long, cap);
    // Budget: the long run should be at most ~45% of the week's running.
    // Long runs can lift the week a little, but never more than 30% above the volume curve.
    const budget = Math.min(Math.max(endurMin, long / 0.45), endurMin * 1.3);
    // Strides in base are useful but not worth protecting; threshold work later is.
    add("quality_run", phase === "base" ? "support" : "key", clamp((budget - long) * 0.3, 30, 60));
    let rest = budget - long - drafts[1].desired;
    let n = 0;
    while (rest >= 25 && n < 4) {
      const len = clamp(rest / Math.max(1, Math.ceil(rest / 55)), 25, 60);
      add("easy_run", n === 0 ? "support" : "filler", len);
      rest -= len;
      n++;
    }
    return { drafts, budget };
  }

  const split = triSplit(p);
  const brickPhase = phase === "build" || phase === "peak";
  const brickRun = brickPhase ? (p.race.type === "ironman" ? 20 : 15) : 0;
  const rideCap = Math.min(LONG_RIDE_CAP[p.race.type], maxDay - brickRun);
  const runCap = LONG_RUN_CAP[p.race.type];
  const longRide = Math.max(45, longMinutes(Math.max(45, p.fitness.longestRideMin), Math.min(peak.ride, rideCap), week, LONG_STEP.ride));
  const longRun = Math.max(30, longMinutes(Math.max(30, p.fitness.longestRunMin), Math.min(peak.run, runCap), week, LONG_STEP.run));
  // Long sessions are ~60% of the endurance week at most.
  const budget = Math.min(Math.max(endurMin, (longRide + longRun + brickRun) / 0.6), endurMin * 1.3);
  const swimMin = budget * split.swim;
  const bikeMin = Math.max(budget * split.bike, longRide);
  const runMin = Math.max(budget * split.run, longRun + brickRun);

  if (brickPhase) add("brick", "key", longRide + brickRun, rideCap + brickRun, { brickRunMin: brickRun });
  else add("long_ride", "key", longRide, rideCap);
  add("long_run", "key", longRun, runCap);

  const swimWeak = p.weakest.includes("swim");
  const poolDays = p.equipment.poolDays.filter(Boolean).length;
  const swimCount = Math.max(1, Math.min(poolDays + (p.equipment.openWater ? 1 : 0), swimWeak && poolDays >= 3 ? 3 : 2));
  const perSwim = clamp(swimMin / swimCount, 30, 75);
  const useOpenWater = p.equipment.openWater && phase === "peak";
  add(useOpenWater ? "open_water" : "swim_endurance", swimWeak ? "key" : "support", perSwim);
  if (swimCount >= 2) add("swim_technique", "support", Math.min(perSwim, 50));
  if (swimCount >= 3) add("swim_technique", "filler", Math.min(perSwim, 45));

  const bikeLeft0 = bikeMin - longRide;
  const runLeft0 = runMin - longRun - brickRun;
  add("quality_ride", brickPhase ? "key" : "support", clamp(bikeLeft0 * 0.6, 40, 90));
  add("quality_run", "support", clamp(runLeft0 * 0.5, 30, 55));
  const bikeLeft = bikeLeft0 - drafts.find((d) => d.kind === "quality_ride")!.desired;
  const runLeft = runLeft0 - drafts.find((d) => d.kind === "quality_run")!.desired;
  if (runLeft >= 25) add("easy_run", p.weakest.includes("run") ? "support" : "filler", clamp(runLeft, 25, 60));
  if (bikeLeft >= 30) add("easy_ride", p.weakest.includes("bike") ? "support" : "filler", clamp(bikeLeft, 30, 90));
  return { drafts, budget };
}

function raceWeekDrafts(p: Profile): Draft[] {
  const d = (kind: SessionKind, priority: Priority, desired: number): Draft => ({
    kind,
    priority,
    desired,
    min: MIN_DURATION[kind],
    max: desired,
  });
  if (p.race.type === "marathon") {
    return [d("quality_run", "key", 35), d("easy_run", "support", 30), d("easy_run", "filler", 25)];
  }
  return [d("quality_ride", "key", 45), d("swim_technique", "support", 30), d("quality_run", "support", 30), d("easy_run", "filler", 20)];
}

function recoveryDrafts(p: Profile): Draft[] {
  // After the race: two short, optional easy sessions. Mobility is added later.
  const tri = isTri(p.race.type);
  return [
    { kind: tri ? "easy_ride" : "easy_run", priority: "filler", desired: 30, min: 20, max: 40 },
    { kind: tri ? "swim_technique" : "easy_run", priority: "filler", desired: 30, min: 20, max: 40 },
  ];
}

function scoreSlot(slot: Slot, draft: Draft, slots: Slot[], idx: number): number {
  const f = free(slot);
  let score = Math.min(f, draft.desired);
  if (isLong(draft.kind)) {
    if (slot.longOk) score += 1000;
    score += f; // biggest window wins
    // Tri: keep long run and long ride on different days (handled by one-per-day) and prefer back-to-back weekend.
  }
  if (isHardDraft(draft) && !isLong(draft.kind)) {
    // Hard days hard, easy days easy: avoid putting quality next to other hard sessions.
    for (const n of [idx - 1, idx + 1]) {
      const nb = slots[n];
      if (nb && nb.sessions.some((x) => isHardDraft(x.draft))) score -= 60;
    }
    // Prefer midweek for quality.
    const di = dayIndex(slot.date);
    if (di >= 1 && di <= 3) score += 10;
    if (slot.longOk) score -= 40; // leave the big day free
  }
  if (!isLong(draft.kind) && slot.longOk && slots.some((s) => s.longOk && s.sessions.length === 0 && s !== slot)) {
    score -= 20;
  }
  return score;
}

function place(slots: Slot[], draft: Draft, allowDouble: boolean): boolean {
  let best = -1;
  let bestScore = -Infinity;
  slots.forEach((slot, i) => {
    const sport = SPORT_OF[draft.kind];
    if (sport === "swim" && draft.kind !== "open_water" && !slot.pool) return;
    if (free(slot) < draft.min) return;
    const count = enduranceCount(slot);
    if (count >= (allowDouble ? 2 : 1)) return;
    if (allowDouble && slot.sessions.some((x) => isLong(x.draft.kind))) return;
    const sc = scoreSlot(slot, draft, slots, i);
    if (sc > bestScore) {
      bestScore = sc;
      best = i;
    }
  });
  if (best < 0) return false;
  const slot = slots[best];
  slot.sessions.push({ draft, minutes: Math.min(draft.desired, free(slot)) });
  return true;
}

export interface BuildContext {
  generation: number;
  /** Don't create sessions before this date (the plan starts mid-week). */
  fromDate: DateStr;
}

export function buildWeek(p: Profile, week: WeekPlan, ctx: BuildContext): Session[] {
  const raceDate = p.race.date;
  const slots: Slot[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(week.start, i);
    if (date < ctx.fromDate) continue;
    if (date >= raceDate && week.phase !== "recovery") continue; // nothing on or after race day except the race
    if (week.phase === "recovery" && date <= addDays(raceDate, 2)) continue;
    const a = p.availability[i];
    // Leave the day before a race light.
    const cap = week.phase === "race" && date === addDays(raceDate, -1) ? Math.min(a.minutes, 20) : a.minutes;
    if (cap <= 0) continue;
    slots.push({ date, capacity: cap, longOk: a.longOk, pool: p.equipment.poolDays[i], sessions: [] });
  }

  // Scale the week down when it starts mid-week.
  const totalAvail = p.availability.reduce((s, d) => s + d.minutes, 0) || 1;
  const remainingAvail = slots.reduce((s, x) => s + x.capacity, 0);
  const target = week.targetMin * Math.min(1, remainingAvail / totalAvail + (remainingAvail < totalAvail ? 0.1 : 0));

  // Two short strength sessions in base/build, one to maintain in peak and taper, none race week.
  const strengthCount =
    week.phase === "base" || week.phase === "build" ? 2 : week.phase === "peak" || week.phase === "taper" ? 1 : 0;
  const strengthMin = p.fitness.experience === "new" ? 20 : 25;
  let endurMin = Math.max(0, target - strengthCount * strengthMin);

  let drafts: Draft[];
  if (week.phase === "race") drafts = raceWeekDrafts(p);
  else if (week.phase === "recovery") drafts = recoveryDrafts(p);
  else {
    const r = enduranceDrafts(p, week, endurMin, Math.max(...slots.map((x) => x.capacity), 0));
    drafts = r.drafts;
    // Long sessions can push the week a little above the volume curve.
    endurMin = Math.min(r.budget, remainingAvail - strengthCount * strengthMin);
  }

  // Place by priority: key, then support, then filler.
  const order: Priority[] = ["key", "support", "filler"];
  const leftovers: Draft[] = [];
  for (const pr of order) {
    for (const d of drafts.filter((x) => x.priority === pr)) {
      if (!place(slots, d, false)) leftovers.push(d);
    }
  }
  // Second pass: let non-filler sessions double up on a day with real spare time.
  for (const d of leftovers) {
    if (d.priority !== "filler") place(slots, d, true);
  }

  // Rebalance toward the target using easy sessions only (never add intensity).
  const endurSessions = slots.flatMap((s) => s.sessions.map((x) => ({ slot: s, x })));
  let total = endurSessions.reduce((a, e) => a + e.x.minutes, 0);
  // Long sessions follow their own progression curve and are not padded here.
  const easyKinds: SessionKind[] = ["easy_run", "easy_ride", "swim_technique"];
  if (week.phase !== "race" && week.phase !== "recovery") {
    for (const kind of easyKinds) {
      for (const e of endurSessions.filter((e) => e.x.draft.kind === kind)) {
        const gap = endurMin - total;
        if (gap <= 5) break;
        const room = Math.min(free(e.slot), e.x.draft.max - e.x.minutes, gap);
        if (room > 0) {
          e.x.minutes += room;
          total += room;
        }
      }
    }
  }
  // Trim if over target: shave filler first.
  for (const e of [...endurSessions].sort((a, b) => order.indexOf(b.x.draft.priority) - order.indexOf(a.x.draft.priority))) {
    const over = total - endurMin * 1.05;
    if (over <= 0 || week.phase === "race") break;
    if (e.x.draft.priority === "key") continue;
    const cut = Math.min(over, e.x.minutes - e.x.draft.min);
    if (cut > 0) {
      e.x.minutes -= cut;
      total -= cut;
    }
  }

  // Still well over (typically a cutback week)? Let go of whole filler, then
  // support sessions. Key sessions are never removed here.
  // Lowest-value sessions go first.
  const VALUE: Partial<Record<SessionKind, number>> = { easy_run: 1, easy_ride: 1, swim_technique: 2, quality_run: 3, quality_ride: 4, swim_endurance: 5, open_water: 5 };
  const removable = slots
    .flatMap((slot) => slot.sessions.map((x) => ({ slot, x })))
    .filter((e) => e.x.draft.priority !== "key")
    .sort((a, b) => order.indexOf(b.x.draft.priority) - order.indexOf(a.x.draft.priority) || (VALUE[a.x.draft.kind] ?? 0) - (VALUE[b.x.draft.kind] ?? 0));
  for (const { slot, x } of removable) {
    if (week.phase === "race" || total <= endurMin * 1.1) break;
    if (total - x.minutes < endurMin * 0.9) continue;
    slot.sessions.splice(slot.sessions.indexOf(x), 1);
    total -= x.minutes;
  }

  // Strength: keep hard days hard. Prefer the same day as a quality session,
  // never on the long day, and not on back-to-back days.
  const strengthDays: number[] = [];
  for (let n = 0; n < strengthCount; n++) {
    let best = -1;
    let bestScore = -Infinity;
    slots.forEach((slot, i) => {
      if (free(slot) < MIN_DURATION.strength) return;
      if (slot.sessions.some((x) => isLong(x.draft.kind) || x.draft.kind === "strength")) return;
      let sc = 0;
      if (slot.sessions.some((x) => x.draft.kind === "quality_run" || x.draft.kind === "quality_ride")) sc += 30;
      if (slot.sessions.length === 0) sc += 20;
      const next = slots[i + 1];
      if (next && next.date === addDays(slot.date, 1) && next.sessions.some((x) => isLong(x.draft.kind))) sc -= 40;
      if (strengthDays.some((d) => Math.abs(d - i) <= 1)) sc -= 60;
      sc += Math.min(free(slot), strengthMin) / 5;
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    });
    if (best < 0) break;
    strengthDays.push(best);
    const slot = slots[best];
    slot.sessions.push({
      draft: { kind: "strength", priority: "support", desired: strengthMin, min: 15, max: strengthMin },
      minutes: Math.min(strengthMin, free(slot)),
    });
  }

  // Mobility: short, uses leftover time only. Rest days first, then after the long session.
  const mobilityTarget = week.phase === "race" ? 1 : 2;
  let mob = 0;
  const mobilityOrder = [...slots].sort((a, b) => a.sessions.length - b.sessions.length || free(b) - free(a));
  for (const slot of mobilityOrder) {
    if (mob >= mobilityTarget) break;
    if (free(slot) < 10) continue;
    if (slot.sessions.some((x) => x.draft.kind === "strength")) continue;
    slot.sessions.push({
      draft: { kind: "mobility", priority: "filler", desired: 15, min: 10, max: 15 },
      minutes: Math.min(15, free(slot)),
    });
    mob++;
  }

  // Materialize.
  const sessions: Session[] = [];
  let n = 0;
  // Strength alternates A/B within the week; mobility rotates its focus.
  let strengthN = 0;
  let mobilityN = 0;
  for (const slot of slots) {
    const hasEndurance = enduranceCount(slot) > 0;
    for (const { draft, minutes } of slot.sessions) {
      const sport = SPORT_OF[draft.kind];
      const duration = round5(minutes) || minutes;
      sessions.push({
        id: `g${ctx.generation}-${slot.date}-${n++}`,
        date: slot.date,
        weekIndex: week.index,
        phase: week.phase,
        kind: draft.kind,
        sport,
        priority: week.reentry && draft.priority === "key" && !isLong(draft.kind) ? "support" : draft.priority,
        durationMin: duration,
        plannedMin: duration,
        hardMin: hardMinutesFor(draft.kind, week.phase, duration, p, week.reentry),
        addOn: (sport === "strength" || sport === "mobility") && hasEndurance ? true : undefined,
        status: "planned",
        brickRunMin: draft.brickRunMin,
        variant: sport === "strength" ? strengthN++ : sport === "mobility" ? week.index * 2 + mobilityN++ : undefined,
        reentry: week.reentry || undefined,
      });
    }
  }

  if (week.phase === "race") {
    sessions.push({
      id: `g${ctx.generation}-${raceDate}-race`,
      date: raceDate,
      weekIndex: week.index,
      phase: "race",
      kind: "race",
      sport: "race",
      priority: "key",
      durationMin: RACE_DURATION[p.race.type],
      plannedMin: RACE_DURATION[p.race.type],
      hardMin: 0,
      status: "planned",
    });
  }

  enforcePolarized(sessions);
  return sessions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Keep hard minutes at or under ~20% of endurance time (Seiler's 80/20). */
export function enforcePolarized(sessions: Session[], limit = 0.2) {
  const endur = sessions.filter((s) => ENDURANCE_SPORTS.includes(s.sport) && s.status !== "removed");
  const total = endur.reduce((a, s) => a + s.durationMin, 0);
  const hard = endur.reduce((a, s) => a + s.hardMin, 0);
  if (total === 0 || hard <= total * limit) return;
  const scale = (total * limit) / hard;
  for (const s of endur) s.hardMin = Math.floor(s.hardMin * scale);
}
