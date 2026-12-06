import { isTri } from "../engine/raceConfig";
import type { Profile, Session } from "../engine/types";
import { mobilityFocus, sessionTitle } from "./titles";
import { zoneText, type Zone } from "./zones";

// Workout content. Every session gets plain-language steps and a short
// "why this works" note tied to an established training principle. The
// principles and their sources are listed in science.ts.

export interface WorkoutCard {
  title: string;
  principle: string;
  summary: string;
  steps: string[];
  why: string;
  zones: { zone: Zone; text: string }[];
}

const r5 = (n: number) => Math.max(0, Math.round(n / 5) * 5);

function fuelingLine(s: Session, p: Profile): string | null {
  if (s.durationMin < 75) return null;
  const tri = isTri(p.race.type);
  if (s.sport === "bike" || s.kind === "brick") {
    return `Fuel like race day: start eating by 30 min and aim for about 60 g of carbs per hour${tri && p.race.type === "ironman" ? ", building toward 75-90 g if your gut tolerates it" : ""}. Drink to thirst.`;
  }
  return "Practise fueling: take a gel or 25-30 g of carbs every 30-40 min from about 40 min in. Your gut needs training too.";
}

/** Split hard minutes into sensible reps. */
function reps(hardMin: number, prefer: number[]): { n: number; len: number } {
  for (const len of prefer) {
    const n = Math.round(hardMin / len);
    if (n >= 2 && n <= 6) return { n, len };
  }
  const len = prefer[prefer.length - 1];
  return { n: Math.max(1, Math.round(hardMin / len)), len };
}

function qualityRun(s: Session, p: Profile, c: WorkoutCard) {
  const d = s.durationMin;
  const easyVersion = s.easyOverride || s.reentry || s.hardMin === 0;
  if (easyVersion) {
    c.zones.push({ zone: "easy", text: zoneText("easy", p) });
    c.steps.push(`${d} min easy and relaxed.`);
    if (!s.easyOverride) c.steps.push("If you feel good near the end, add 4 relaxed 20-second strides. If not, skip them.");
    c.principle = "Aerobic base";
    c.why = s.reentry
      ? "First week back: easy running rebuilds the habit and the aerobic engine without the injury risk of jumping straight back into hard efforts."
      : "Easy running is where most endurance fitness is built: more mitochondria, more capillaries, a stronger heart. Swapping intensity for easy time today is a smart trade, not a loss.";
    return;
  }
  if (s.phase === "base") {
    const strides = Math.max(4, Math.min(8, Math.round(s.hardMin * 2)));
    c.zones.push({ zone: "easy", text: zoneText("easy", p) }, { zone: "strides", text: zoneText("strides", p) });
    c.steps.push(`${Math.max(10, d - 8)} min easy.`, `Then ${strides} × 20-second strides with 60-90 seconds of walking or easy jogging between.`, "Finish with 2-3 min easy.");
    c.principle = "Running economy";
    c.why = "Strides are short, quick, relaxed bursts. They teach your legs to move fast efficiently without building fatigue, which makes every pace feel a little easier. They're the lowest-cost speed work there is.";
    return;
  }
  const time = p.race.goal === "time" && p.race.type === "marathon";
  const warm = Math.min(15, Math.max(10, Math.round(d * 0.25)));
  if (s.phase === "build" || (s.phase === "peak" && !time)) {
    const { n, len } = reps(s.hardMin, [8, 6, 5, 4]);
    const rest = len >= 8 ? 2 : 1.5;
    const cool = Math.max(5, d - warm - n * len - (n - 1) * rest);
    c.zones.push({ zone: "easy", text: zoneText("easy", p) }, { zone: "threshold", text: zoneText("threshold", p) });
    c.steps.push(`${warm} min easy warm-up.`, `${n} × ${len} min at threshold, with ${rest} min easy jog between.`, `${r5(cool) || 5} min easy cool-down.`);
    c.principle = "Lactate threshold";
    c.why = "Threshold work raises the pace you can hold before fatigue builds quickly. Breaking it into reps gets you the benefit with less strain than one long hard effort, so you recover in time for the next key session.";
    return;
  }
  if (s.phase === "peak") {
    const block = Math.max(10, s.hardMin);
    c.zones.push({ zone: "easy", text: zoneText("easy", p) }, { zone: "steady", text: zoneText("steady", p) });
    c.steps.push(`${warm} min easy.`, `${block} min at goal marathon pace, split into 2 blocks with 3 min easy between if you like.`, `${Math.max(5, r5(d - warm - block - 3))} min easy.`);
    c.principle = "Race specificity";
    c.why = "In the final block before the taper, training gets more race-like. Running at goal pace teaches you exactly what it feels like and builds confidence that you can hold it.";
    return;
  }
  // taper and race week
  const { n, len } = reps(Math.max(4, s.hardMin), [2, 1]);
  c.zones.push({ zone: "easy", text: zoneText("easy", p) }, { zone: "threshold", text: zoneText("threshold", p) });
  c.steps.push(`${Math.max(10, d - n * len * 2 - 5)} min easy.`, `${n} × ${len} min at race effort, with ${len} min easy between.`, "5 min easy to finish.");
  c.principle = "Taper";
  c.why = "In a taper you cut volume but keep a little intensity. Short efforts keep your legs sharp while fatigue drains away. Research on tapering shows this beats simply resting.";
}

function qualityRide(s: Session, p: Profile, c: WorkoutCard) {
  const d = s.durationMin;
  const indoor = p.equipment.bikeTrainer ? " Works well on the trainer." : "";
  if (s.easyOverride || s.reentry || s.hardMin === 0) {
    c.zones.push({ zone: "easy", text: zoneText("easy", p, "bike") });
    c.steps.push(`${d} min easy spinning, relaxed cadence around 85-95 rpm.${indoor}`);
    c.principle = "Aerobic base";
    c.why = "Easy riding builds the aerobic engine with almost no injury risk. On a rough day, this keeps you moving forward without digging a hole.";
    return;
  }
  const warm = Math.min(15, Math.max(10, Math.round(d * 0.25)));
  if (s.phase === "base") {
    const { n, len } = reps(s.hardMin, [5, 4]);
    c.zones.push({ zone: "easy", text: zoneText("easy", p, "bike") }, { zone: "steady", text: zoneText("steady", p, "bike") });
    c.steps.push(`${warm} min easy.`, `${n} × ${len} min steady (tempo) with 3 min easy between.${indoor}`, "Easy for the rest.");
    c.principle = "Aerobic base";
    c.why = "Gentle tempo efforts in the base phase build muscular endurance on the bike without the fatigue of hard intervals. It's a bridge from easy riding to the harder work in the build phase.";
    return;
  }
  if (s.phase === "taper" || s.phase === "race") {
    const n = Math.max(3, Math.min(5, Math.round(s.hardMin / 2)));
    c.zones.push({ zone: "easy", text: zoneText("easy", p, "bike") }, { zone: "threshold", text: zoneText("threshold", p, "bike") });
    c.steps.push(`${warm} min easy.`, `${n} × 1-2 min at race effort or a bit above, with 2-3 min easy between.`, "Easy to finish. Check your race bike and gear while you're at it.");
    c.principle = "Taper";
    c.why = "Short openers keep your legs responsive while the taper sheds fatigue. You should finish feeling like you could have done more. That's the point.";
    return;
  }
  const { n, len } = reps(s.hardMin, [15, 12, 10, 8]);
  const zone: Zone = s.phase === "peak" ? "steady" : "threshold";
  c.zones.push({ zone: "easy", text: zoneText("easy", p, "bike") }, { zone, text: zoneText(zone, p, "bike") });
  c.steps.push(`${warm} min easy.`, `${n} × ${len} min ${s.phase === "peak" ? "at goal race effort" : "at threshold"}, with ${Math.max(3, Math.round(len / 3))} min easy between.${indoor}`, "Easy spin to finish.");
  c.principle = s.phase === "peak" ? "Race specificity" : "Lactate threshold";
  c.why =
    s.phase === "peak"
      ? "Long blocks at race effort teach you exactly what your race pace feels like, and build the confidence that you can hold it while still running afterwards."
      : "Threshold intervals lift the effort you can sustain for a long time. On the bike, that means riding faster at the same effort on race day and arriving at the run fresher.";
}

function swim(s: Session, p: Profile, c: WorkoutCard) {
  const d = s.durationMin;
  const cont = Math.max(2, Math.min(p.fitness.swimContinuousMin || 5, 10));
  if (s.kind === "open_water") {
    c.zones.push({ zone: "easy", text: zoneText("easy", p, "swim") });
    c.steps.push(
      "Never swim open water alone. Bring a buddy or swim where there's a lifeguard, and use a bright tow float.",
      "5-10 min easy to settle your breathing (cold water takes a few minutes to get used to).",
      `Main: ${Math.max(2, Math.round((d - 15) / 8))} × 6 min steady, sighting every 6-9 strokes, 1 min easy between.`,
      "Practise one or two race starts and turns around a buoy or landmark if you can.",
    );
    c.principle = "Race specificity";
    c.why = "Open water is a different skill: no walls, no lane lines, cold, and you have to sight. A few practice swims make race-day nerves far smaller than any amount of pool fitness.";
    return;
  }
  const warm = Math.min(10, Math.round(d * 0.2));
  if (s.kind === "swim_technique") {
    c.zones.push({ zone: "easy", text: zoneText("easy", p, "swim") });
    c.steps.push(
      `${warm} min easy, mixing strokes.`,
      "Drills, 4-6 lengths each with rest as needed: catch-up, fingertip drag, 6-kick switch, sculling.",
      `${Math.max(5, d - warm - 20)} min of relaxed freestyle, breathing every 3 strokes, focusing on a long, smooth stroke.`,
      "5 min easy.",
    );
    c.principle = "Swim technique";
    c.why = "In swimming, technique matters more than fitness for most adult-onset swimmers. Drills fix the small things (body position, catch, breathing) that make swimming feel hard. Less drag means more speed for the same effort.";
    return;
  }
  const main = Math.max(10, d - warm - 8);
  const hard = s.hardMin > 0 && !s.easyOverride;
  const repLen = Math.min(cont, 8);
  const n = Math.max(2, Math.round(main / (repLen + 0.5)));
  c.zones.push({ zone: "easy", text: zoneText("easy", p, "swim") });
  if (hard) c.zones.push({ zone: "threshold", text: zoneText("threshold", p, "swim") });
  c.steps.push(
    `${warm} min easy with a few drill lengths.`,
    hard
      ? `Main: ${n} × ${repLen} min, alternating steady and strong (comfortably hard), 30 seconds rest between.`
      : `Main: ${n} × ${repLen} min steady with 30 seconds rest between. Build to longer continuous swims as it gets easier.`,
    "5 min easy.",
  );
  c.principle = "Aerobic base";
  c.why = p.weakest.includes("swim")
    ? "Swim is your limiter, so it gets an extra-protected spot in your week. Short rest intervals build the ability to keep swimming steadily, which is exactly what the race asks for."
    : "Steady repeats with short rest build swim endurance without wrecking your stroke. Reps are matched to how long you can currently swim continuously.";
}

function strength(s: Session, p: Profile, c: WorkoutCard) {
  const gym = p.equipment.gym;
  const tri = isTri(p.race.type);
  const a = (s.variant ?? 0) % 2 === 0;
  const short = s.durationMin < 20;
  const sets = short ? 2 : 3;
  const lines = a
    ? [
        `Rear-foot-elevated split squat: ${sets} × 6-8 per leg ${gym ? "holding dumbbells" : "(hold a loaded backpack)"}.`,
        `Single-leg Romanian deadlift: ${sets} × 8 per leg.`,
        `Calf raises, straight knee then bent knee: ${sets} × 12 each, slow on the way down.`,
        "Side plank: 2 × 30 sec per side.",
        tri ? "Band pull-aparts: 2 × 15 (shoulder health for swimming)." : "Dead bug: 2 × 8 per side.",
      ]
    : [
        `${gym ? "Goblet squat or trap-bar deadlift" : "Goblet squat with a backpack or jug"}: ${sets} × 6-8.`,
        `Hip thrust or glute bridge: ${sets} × 10.`,
        `Single-leg calf raise off a step: ${sets} × 10 per leg.`,
        "Copenhagen plank (short lever, knee on bench): 2 × 20 sec per side.",
        tri ? "Prone Y-T-W raises: 2 × 8 each." : "Pallof press or band anti-rotation: 2 × 10 per side.",
      ];
  c.steps.push(...(short ? lines.slice(0, 3) : lines));
  c.steps.push("Pick a load where the last 2 reps are hard but your form stays clean. Rest 60-90 sec between sets.");
  if (s.addOn) c.steps.unshift("Do this right after today's session, so hard days stay hard and easy days stay easy.");
  c.principle = "Injury resilience";
  c.why =
    "Heavy-ish strength work improves running and cycling economy and makes tendons and muscles more robust. For athletes over 35, it's one of the best-supported ways to stay injury-free. 20 minutes, twice a week, is enough.";
}

function mobility(s: Session, p: Profile, c: WorkoutCard) {
  const focus = mobilityFocus(s.variant, isTri(p.race.type));
  c.title = `Mobility: ${focus.toLowerCase()}`;
  const routines: Record<string, string[]> = {
    "Hips & glutes": ["90/90 hip switches: 8 per side.", "Couch stretch (hip flexor): 45 sec per side.", "Glute bridge with 2-sec hold: 12.", "World's greatest stretch: 5 per side."],
    "Calves, ankles & feet": ["Wall ankle rocks (knee over toes): 12 per side.", "Calf stretch against a wall, straight and bent knee: 30 sec each.", "Toe yoga and short-foot holds: 1 min.", "Slow single-leg balance with eyes closed: 30 sec per side."],
    "Outer hip & IT band": [
      "Side-lying leg raises: 12 per side.",
      "Clamshells with a band: 15 per side.",
      "Figure-four stretch: 45 sec per side.",
      "Foam-roll the outer glute and quads (not the IT band itself): 1 min per side.",
    ],
    "Shoulders & upper back": ["Thread-the-needle: 8 per side.", "Wall slides: 10.", "Doorway chest stretch: 45 sec.", "Band external rotation: 12 per side."],
  };
  c.steps.push(...routines[focus], "Breathe slowly. Nothing should hurt; mild stretch only.");
  c.principle = "Injury resilience";
  c.why =
    focus === "Outer hip & IT band"
      ? "You can't really stretch the IT band itself. IT band pain usually comes from weak or tired hip muscles, so this routine works the muscles that control it."
      : "The hips, calves and ankles take the most load in endurance training. A few minutes here keeps you moving well and catches small problems before they become injuries.";
}

export function describeSession(s: Session, p: Profile): WorkoutCard {
  const c: WorkoutCard = { title: sessionTitle(s), principle: "", summary: "", steps: [], why: "", zones: [] };
  const d = s.durationMin;
  switch (s.kind) {
    case "quality_run":
      qualityRun(s, p, c);
      break;
    case "quality_ride":
      qualityRide(s, p, c);
      break;
    case "long_run": {
      const mp = s.hardMin > 0 && !s.easyOverride;
      c.zones.push({ zone: "easy", text: zoneText("easy", p) });
      if (mp) {
        c.zones.push({ zone: "steady", text: zoneText("steady", p) });
        c.steps.push(`${d - s.hardMin} min easy.`, `Final ${s.hardMin} min at goal marathon pace. Ease off if form falls apart.`);
      } else {
        c.steps.push(`${d} min easy, at a pace you could hold a conversation at the whole way.`, "Walk breaks are fine. Time on feet is what counts.");
      }
      if (s.shortened) c.steps.push("Short on time today? This keeps the aerobic signal going. If a longer window opens this week, use Move instead.");
      c.principle = "Aerobic endurance";
      c.why = mp
        ? "Finishing a long run at goal pace teaches your body to hold race pace on tired legs, which is exactly what the last 10 km of a marathon asks for."
        : "The long run is the cornerstone of endurance training. It builds fat-burning capacity, strengthens muscles and tendons for the distance, and teaches your body and mind to keep going. It's protected in your plan for that reason.";
      break;
    }
    case "long_ride":
      c.zones.push({ zone: "easy", text: zoneText("easy", p, "bike") });
      c.steps.push(`${d} min easy to steady riding. Keep it conversational; resist chasing other riders.`);
      if (p.equipment.bikeTrainer && d > 120) c.steps.push("Indoors? Rides over 2 h are tough on a trainer. Break it up with a few 5-min easy-spin segments and good entertainment.");
      c.principle = "Aerobic endurance";
      c.why = "Long rides build the durability to ride for hours and still run afterwards. They also train your gut to take in fuel, which is often what decides how a long triathlon goes.";
      break;
    case "brick": {
      const run = s.brickRunMin ?? 15;
      c.zones.push({ zone: "easy", text: zoneText("easy", p, "bike") }, { zone: "steady", text: zoneText("steady", p) });
      c.steps.push(
        `Ride ${d - run} min easy to steady. ${s.hardMin > 0 ? "Include 2 blocks of 10 min at goal race effort in the second half." : ""}`.trim(),
        "Set up your run gear before you start so the change takes under 5 min.",
        `Run ${run} min off the bike: first 5 min easy while your legs adjust, then settle at goal race effort.`,
      );
      c.principle = "Race specificity";
      c.why = "Running straight after riding feels strange: heavy, wooden legs. Brick sessions teach your body to make that switch so it feels familiar on race day. This is long-standing coaching practice rather than a lab finding, but nearly every triathlon coach uses it.";
      break;
    }
    case "easy_run":
    case "shakeout":
      c.zones.push({ zone: "easy", text: zoneText("easy", p) });
      c.steps.push(`${d} min easy.`, p.equipment.treadmill ? "Treadmill is fine if it's dark, icy or the kids are asleep upstairs." : "Any route, any surface.");
      c.principle = "Aerobic base";
      c.why = "Easy runs add aerobic volume with little stress. Roughly 80% of your training is easy on purpose: it's how you build fitness week after week without breaking down.";
      break;
    case "easy_ride":
      c.zones.push({ zone: "easy", text: zoneText("easy", p, "bike") });
      c.steps.push(`${d} min easy spinning, cadence around 85-95 rpm.`);
      c.principle = "Aerobic base";
      c.why = "Easy riding adds aerobic volume without pounding your legs, which leaves you fresh for the key sessions.";
      break;
    case "swim_endurance":
    case "swim_technique":
    case "open_water":
      swim(s, p, c);
      break;
    case "strength":
      strength(s, p, c);
      break;
    case "mobility":
      mobility(s, p, c);
      break;
    case "race":
      c.steps.push(
        "Start slower than you think you should. The first third should feel easy.",
        "Stick to the fueling you practised. Nothing new on race day.",
        "When it gets hard, and it will, focus on the next aid station, not the finish.",
        "You fit this around a job and a family. Enjoy it.",
      );
      c.principle = "Race day";
      c.why = "Pacing is the biggest race-day decision you control. Most age-group athletes lose more time to a fast start than anywhere else.";
      break;
  }
  if (s.easyOverride && s.kind !== "quality_run" && s.kind !== "quality_ride") {
    c.steps.unshift("Keep the whole session easy today, whatever the plan said.");
  }
  const fuel = fuelingLine(s, p);
  if (fuel && s.kind !== "race") c.steps.push(fuel);
  c.summary = c.steps[0] ?? "";
  if (s.kind === "mobility" && !c.title.startsWith("Mobility:")) c.title = "Mobility";
  return c;
}
