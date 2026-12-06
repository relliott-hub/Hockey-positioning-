"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ConnectStravaButton, useStravaCallback, useStravaStatus } from "@/components/Strava";
import { stravaActivities, StravaError, STRAVA_ERRORS } from "@/lib/strava/client";
import { estimateFitness } from "@/lib/strava/import";
import { Badge, Button, Card, Chip } from "@/components/ui";
import { addDays, DAY_NAMES, DAY_SHORT, dayIndex, fmtMin, mondayOf } from "@/lib/engine/dates";
import { assessFeasibility } from "@/lib/engine/feasibility";
import { generatePlan } from "@/lib/engine/plan";
import { RACE_LABEL, isTri } from "@/lib/engine/raceConfig";
import type { DayAvailability, Discipline, Experience, GoalType, Profile, RaceType, ZoneMethod } from "@/lib/engine/types";
import { sessionsInWeek } from "@/lib/engine/stats";
import { describeSession } from "@/lib/content/workouts";
import { useStore } from "@/lib/store";

const DRAFT_KEY = "steady.onboarding";

const MINUTE_STEPS = [0, 20, 30, 45, 60, 75, 90, 120, 150, 180, 210, 240, 300, 360];

const PRESETS: { name: string; desc: string; days: [number, boolean][] }[] = [
  {
    name: "Early mornings + weekend",
    desc: "Short sessions before the house wakes up, longer on the weekend",
    days: [[45, false], [0, false], [45, false], [45, false], [0, false], [120, true], [90, true]],
  },
  {
    name: "Lunch breaks + one long day",
    desc: "Weekday lunch sessions, one big weekend window",
    days: [[40, false], [40, false], [0, false], [40, false], [40, false], [150, true], [0, false]],
  },
  {
    name: "Triathlon week",
    desc: "Six days, two longer weekend windows",
    days: [[60, false], [45, false], [60, false], [45, false], [0, false], [180, true], [120, true]],
  },
];

function defaultProfile(today: string): Profile {
  // Default race: a Sunday about 20 weeks out.
  const sunday = addDays(mondayOf(today), 20 * 7 + 6);
  return {
    race: { type: "marathon", date: sunday, goal: "finish" },
    fitness: { experience: "some", weeklyHours: 3, longestRunMin: 45, longestRideMin: 60, swimContinuousMin: 10 },
    availability: PRESETS[0].days.map(([minutes, longOk]) => ({ minutes, longOk })),
    equipment: { poolDays: [true, false, false, true, false, false, false], treadmill: false, bikeTrainer: false, gym: false, openWater: false },
    weakest: [],
    zones: { method: "rpe" },
    createdAt: new Date().toISOString(),
  };
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const idx = MINUTE_STEPS.findIndex((m) => m >= value);
  const i = idx < 0 ? MINUTE_STEPS.length - 1 : idx;
  return (
    <div className="flex items-center gap-1">
      <button
        className="h-11 w-11 rounded-full border border-line bg-white text-xl disabled:opacity-30"
        onClick={() => onChange(MINUTE_STEPS[Math.max(0, i - 1)])}
        disabled={i === 0}
        aria-label="Less time"
      >
        −
      </button>
      <span className={`w-20 text-center text-sm font-semibold ${value === 0 ? "text-muted" : ""}`}>{value === 0 ? "Rest" : fmtMin(value)}</span>
      <button
        className="h-11 w-11 rounded-full border border-line bg-white text-xl disabled:opacity-30"
        onClick={() => onChange(MINUTE_STEPS[Math.min(MINUTE_STEPS.length - 1, i + 1)])}
        disabled={i === MINUTE_STEPS.length - 1}
        aria-label="More time"
      >
        +
      </button>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="font-semibold">{label}</p>
      {hint && <p className="-mt-1 text-sm text-muted">{hint}</p>}
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export default function Onboarding() {
  const { today, saveProfile, data } = useStore();
  const router = useRouter();
  // A draft survives the round trip to Strava's login page.
  const draft = (() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      return raw ? (JSON.parse(raw) as { p: Profile; step: number }) : null;
    } catch {
      return null;
    }
  })();
  const [p, setP] = useState<Profile>(() => draft?.p ?? data.profile ?? defaultProfile(today));
  const [step, setStep] = useState(draft?.step ?? (data.profile ? 1 : 0));
  const [strava] = useStravaStatus();
  const [stravaNotes, setStravaNotes] = useState<string[] | null>(null);
  const [stravaBusy, setStravaBusy] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ p, step }));
    } catch {
      /* ignore */
    }
  }, [p, step]);

  const fillFromStrava = async () => {
    setStravaBusy(true);
    try {
      const acts = await stravaActivities(addDays(today, -120));
      const f = estimateFitness(acts, today);
      const snapDown = (v: number, opts: number[]) => opts.filter((o) => o <= v).at(-1) ?? opts[0];
      setP((x) => ({
        ...x,
        fitness: {
          ...x.fitness,
        weeklyHours: [0, 1, 2, 3, 4, 5, 6, 8, 10].reduce((b, o) => (Math.abs(o - f.weeklyHours) < Math.abs(b - f.weeklyHours) ? o : b), 0),
        longestRunMin: snapDown(f.longestRunMin, [0, 20, 30, 45, 60, 90, 120, 150]),
        longestRideMin: snapDown(f.longestRideMin, [0, 30, 60, 90, 120, 180, 240]),
        },
      }));
      setStravaNotes([...f.notes, "Answers below are filled in from Strava. Adjust anything that looks off."]);
    } catch (e) {
      setStravaNotes([STRAVA_ERRORS[e instanceof StravaError ? e.code : "strava_error"]]);
    }
    setStravaBusy(false);
  };
  useStravaCallback(() => void fillFromStrava());
  const tri = isTri(p.race.type);
  const steps = ["Welcome", "Race", "Fitness", "Your week", "Gear", "Review"];

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const setRace = (v: Partial<Profile["race"]>) => setP((x) => ({ ...x, race: { ...x.race, ...v } }));
  const setFit = (v: Partial<Profile["fitness"]>) => setP((x) => ({ ...x, fitness: { ...x.fitness, ...v } }));
  const setEq = (v: Partial<Profile["equipment"]>) => setP((x) => ({ ...x, equipment: { ...x.equipment, ...v } }));
  const setDay = (i: number, v: Partial<DayAvailability>) =>
    setP((x) => ({ ...x, availability: x.availability.map((d, j) => (j === i ? { ...d, ...v } : d)) }));

  const feasibility = useMemo(() => (step === 5 ? assessFeasibility(p, today) : null), [p, step, today]);
  const preview = useMemo(() => {
    if (step !== 5) return null;
    const plan = generatePlan(p, today);
    const wk = plan.weeks.find((w) => w.start > today && !w.isCutback) ?? plan.weeks[0];
    return { week: wk, sessions: sessionsInWeek(plan, wk.start) };
  }, [p, step, today]);

  const total = p.availability.reduce((a, d) => a + d.minutes, 0);
  const raceInPast = p.race.date <= addDays(today, 14);

  const finish = () => {
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    saveProfile({ ...p, createdAt: data.profile?.createdAt ?? new Date().toISOString() });
    router.replace("/today");
  };

  return (
    <div className="space-y-6">
      {step > 0 && (
        <div className="flex items-center gap-3">
          <button className="min-h-11 text-accent" onClick={() => setStep(step - 1)} aria-label="Back">
            ← Back
          </button>
          <div className="flex flex-1 gap-1" aria-label={`Step ${step} of 5`}>
            {steps.slice(1).map((_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-accent" : "bg-line"}`} />
            ))}
          </div>
        </div>
      )}

      {step === 0 && (
        <div className="space-y-6 pt-8">
          <p className="text-4xl" aria-hidden>
            🏃‍♀️🚴‍♂️🏊
          </p>
          <h1 className="text-3xl font-bold leading-tight">Training that fits the life you actually have.</h1>
          <p className="text-lg text-muted">
            Tell us your race, your fitness and the hours you really have. You'll get a science-backed plan built around your week, and it reshuffles itself when the week blows up.
          </p>
          <ul className="space-y-2 text-[15px]">
            <li>✓ Built from your schedule, not a template</li>
            <li>✓ Missed a session? The week adapts. No guilt, no piling on.</li>
            <li>✓ Every workout tells you why it matters</li>
          </ul>
          <Button className="w-full text-lg" onClick={() => setStep(1)}>
            Let's start (about 3 minutes)
          </Button>
          <p className="text-center text-xs text-muted">Your data stays on this device.</p>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <h1 className="text-2xl font-bold">What are you training for?</h1>
          <Field label="Race">
            {(Object.keys(RACE_LABEL) as RaceType[]).map((t) => (
              <Chip key={t} active={p.race.type === t} onClick={() => setRace({ type: t })}>
                {RACE_LABEL[t]}
              </Chip>
            ))}
          </Field>
          <div className="space-y-2">
            <label htmlFor="race-date" className="font-semibold">
              Race date
            </label>
            <input
              id="race-date"
              type="date"
              value={p.race.date}
              min={addDays(today, 21)}
              onChange={(e) => setRace({ date: e.target.value })}
              className="block min-h-12 w-full rounded-xl border border-line bg-white px-3"
            />
            {raceInPast && <p className="text-sm text-red-700">Pick a date at least 3 weeks away.</p>}
          </div>
          <Field label="Goal">
            {(["finish", "time"] as GoalType[]).map((g) => (
              <Chip key={g} active={p.race.goal === g} onClick={() => setRace({ goal: g })}>
                {g === "finish" ? "Finish strong" : "Chase a time"}
              </Chip>
            ))}
          </Field>
          {p.race.goal === "time" && (
            <div className="space-y-2">
              <label htmlFor="goal-time" className="font-semibold">
                Goal time <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="goal-time"
                placeholder={p.race.type === "marathon" ? "e.g. 3:45" : "e.g. 5:30"}
                value={p.race.goalTime ?? ""}
                onChange={(e) => setRace({ goalTime: e.target.value })}
                className="block min-h-12 w-full rounded-xl border border-line bg-white px-3"
              />
            </div>
          )}
          <Button className="w-full" disabled={raceInPast} onClick={() => setStep(2)}>
            Next
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <h1 className="text-2xl font-bold">Where are you starting from?</h1>
          <p className="-mt-3 text-muted">Honest answers make a safer plan. Rough is fine.</p>
          {strava?.configured &&
            (strava.connected ? (
              <Button kind="secondary" className="w-full" onClick={fillFromStrava} disabled={stravaBusy}>
                {stravaBusy ? "Reading your Strava…" : "Fill this in from Strava"}
              </Button>
            ) : (
              <ConnectStravaButton returnTo="/onboarding" label="Fill this in from Strava" />
            ))}
          {stravaNotes && (
            <Card className="space-y-1 text-sm">
              {stravaNotes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </Card>
          )}
          <Field label="Endurance experience">
            {(
              [
                ["new", "New to this"],
                ["some", "A race or two"],
                ["experienced", "Several seasons"],
              ] as [Experience, string][]
            ).map(([v, l]) => (
              <Chip key={v} active={p.fitness.experience === v} onClick={() => setFit({ experience: v })}>
                {l}
              </Chip>
            ))}
          </Field>
          <Field label="Endurance training per week lately" hint="Running, riding and swimming, averaged over the last month. Don't count gym time.">
            {[0, 1, 2, 3, 4, 5, 6, 8, 10].map((h) => (
              <Chip key={h} active={p.fitness.weeklyHours === h} onClick={() => setFit({ weeklyHours: h })}>
                {h === 0 ? "None" : h === 10 ? "10+ h" : `${h} h`}
              </Chip>
            ))}
          </Field>
          <Field label="Longest run in the last month">
            {[0, 20, 30, 45, 60, 90, 120, 150].map((m) => (
              <Chip key={m} active={p.fitness.longestRunMin === m} onClick={() => setFit({ longestRunMin: m })}>
                {m === 0 ? "None" : fmtMin(m)}
              </Chip>
            ))}
          </Field>
          {tri && (
            <>
              <Field label="Longest ride in the last month">
                {[0, 30, 60, 90, 120, 180, 240].map((m) => (
                  <Chip key={m} active={p.fitness.longestRideMin === m} onClick={() => setFit({ longestRideMin: m })}>
                    {m === 0 ? "None" : fmtMin(m)}
                  </Chip>
                ))}
              </Field>
              <Field label="How long can you swim without stopping?">
                {[0, 2, 5, 10, 20, 30].map((m) => (
                  <Chip key={m} active={p.fitness.swimContinuousMin === m} onClick={() => setFit({ swimContinuousMin: m })}>
                    {m === 0 ? "A length or two" : `${m} min`}
                  </Chip>
                ))}
              </Field>
            </>
          )}
          <div className="space-y-2">
            <label htmlFor="age" className="font-semibold">
              Age <span className="font-normal text-muted">(optional; 45+ gets more frequent easy weeks)</span>
            </label>
            <input
              id="age"
              inputMode="numeric"
              value={p.fitness.age ?? ""}
              onChange={(e) => setFit({ age: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : undefined })}
              className="block min-h-12 w-32 rounded-xl border border-line bg-white px-3"
            />
          </div>
          <Button className="w-full" onClick={() => setStep(3)}>
            Next
          </Button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <h1 className="text-2xl font-bold">What does your week really look like?</h1>
          <p className="-mt-2 text-muted">Set the time you can count on most weeks, not your best-case week. Star the days that can hold a long session.</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {PRESETS.map((pr) => (
              <button
                key={pr.name}
                onClick={() => set("availability", pr.days.map(([minutes, longOk]) => ({ minutes, longOk })))}
                className="min-w-44 rounded-xl border border-line bg-white p-3 text-left text-sm hover:border-accent"
              >
                <span className="block font-semibold">{pr.name}</span>
                <span className="text-muted">{pr.desc}</span>
              </button>
            ))}
          </div>
          <Card className="divide-y divide-line p-0">
            {p.availability.map((d, i) => (
              <div key={i} className="flex items-center justify-between px-3 py-2">
                <span className="w-12 font-semibold">{DAY_SHORT[i]}</span>
                <Stepper value={d.minutes} onChange={(m) => setDay(i, { minutes: m, longOk: m === 0 ? false : d.longOk })} />
                <button
                  onClick={() => setDay(i, { longOk: !d.longOk })}
                  disabled={d.minutes === 0}
                  aria-pressed={d.longOk}
                  aria-label={`${DAY_NAMES[i]} can hold a long session`}
                  className={`h-11 w-11 rounded-full text-xl disabled:opacity-20 ${d.longOk ? "text-amber-500" : "text-stone-300"}`}
                >
                  ★
                </button>
              </div>
            ))}
          </Card>
          <p className="text-center font-semibold">
            {fmtMin(total)} a week across {p.availability.filter((d) => d.minutes > 0).length} days
          </p>
          <div className="space-y-2">
            <label htmlFor="nogo" className="font-semibold">
              Anything we should know? <span className="font-normal text-muted">(optional)</span>
            </label>
            <textarea
              id="nogo"
              rows={2}
              placeholder="e.g. Tuesday is hockey practice. Every other weekend I have the kids solo."
              value={p.noGo ?? ""}
              onChange={(e) => set("noGo", e.target.value)}
              className="block w-full rounded-xl border border-line bg-white p-3"
            />
            <p className="text-xs text-muted">Set those days to Rest above, and the plan will never touch them.</p>
          </div>
          <Button className="w-full" disabled={total < 60} onClick={() => setStep(4)}>
            Next
          </Button>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-6">
          <h1 className="text-2xl font-bold">Gear and how you like to measure effort</h1>
          {tri && (
            <>
              <Field label="Pool days" hint="Days you can get to a pool.">
                {DAY_SHORT.map((d, i) => (
                  <Chip
                    key={d}
                    active={p.equipment.poolDays[i]}
                    onClick={() => setEq({ poolDays: p.equipment.poolDays.map((v, j) => (j === i ? !v : v)) })}
                    className="min-w-14"
                  >
                    {d}
                  </Chip>
                ))}
              </Field>
              <Field label="Weakest discipline" hint="It gets a little extra time and protection. Pick any.">
                {(["swim", "bike", "run"] as Discipline[]).map((d) => (
                  <Chip
                    key={d}
                    active={p.weakest.includes(d)}
                    onClick={() => set("weakest", p.weakest.includes(d) ? p.weakest.filter((x) => x !== d) : [...p.weakest, d])}
                  >
                    {d[0].toUpperCase() + d.slice(1)}
                  </Chip>
                ))}
              </Field>
            </>
          )}
          <Field label="What do you have access to?">
            <Chip active={p.equipment.treadmill} onClick={() => setEq({ treadmill: !p.equipment.treadmill })}>
              Treadmill
            </Chip>
            <Chip active={p.equipment.gym} onClick={() => setEq({ gym: !p.equipment.gym })}>
              Gym / weights
            </Chip>
            {tri && (
              <>
                <Chip active={p.equipment.bikeTrainer} onClick={() => setEq({ bikeTrainer: !p.equipment.bikeTrainer })}>
                  Indoor bike trainer
                </Chip>
                <Chip active={p.equipment.openWater} onClick={() => setEq({ openWater: !p.equipment.openWater })}>
                  Open water nearby
                </Chip>
              </>
            )}
          </Field>
          <Field label="How should we describe effort?" hint="You can change this later.">
            {(
              [
                ["rpe", "By feel (RPE)"],
                ["hr", "Heart rate"],
                ["pace", "Pace"],
              ] as [ZoneMethod, string][]
            ).map(([v, l]) => (
              <Chip key={v} active={p.zones.method === v} onClick={() => set("zones", { ...p.zones, method: v })}>
                {l}
              </Chip>
            ))}
          </Field>
          {p.zones.method === "hr" && (
            <div className="space-y-2">
              <label htmlFor="maxhr" className="font-semibold">
                Max heart rate <span className="font-normal text-muted">(optional, gives you bpm ranges)</span>
              </label>
              <input
                id="maxhr"
                inputMode="numeric"
                value={p.zones.maxHr ?? ""}
                onChange={(e) => set("zones", { ...p.zones, maxHr: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : undefined })}
                className="block min-h-12 w-32 rounded-xl border border-line bg-white px-3"
              />
            </div>
          )}
          <Button className="w-full" onClick={() => setStep(5)}>
            See my plan
          </Button>
        </div>
      )}

      {step === 5 && feasibility && preview && (
        <div className="space-y-5">
          <h1 className="text-2xl font-bold">Here's the honest picture</h1>
          <Card
            className={
              feasibility.verdict === "good" ? "border-emerald-200 bg-emerald-50" : feasibility.verdict === "tight" ? "border-amber-200 bg-amber-50" : "border-red-200 bg-red-50"
            }
          >
            <p className="text-lg font-bold">
              {feasibility.verdict === "good" && "✓ Your week supports this goal."}
              {feasibility.verdict === "tight" && "Doable, but tight."}
              {feasibility.verdict === "unrealistic" && "This goal doesn't fit your week right now."}
            </p>
            <p className="mt-1 text-sm">
              {RACE_LABEL[p.race.type]}, {p.race.goal === "finish" ? "finish strong" : "time goal"} · {feasibility.weeksToRace} weeks · {fmtMin(feasibility.availableMin)} a week available
            </p>
            {feasibility.reasons.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {feasibility.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            {feasibility.alternatives.length > 0 && (
              <div className="mt-3 space-y-1 text-sm">
                <p className="font-semibold">What your time does support:</p>
                <ul className="list-disc space-y-1 pl-5">
                  {feasibility.alternatives.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
                <p className="pt-1 text-muted">You can still go ahead. The plan will use the time you have as well as it can, and we'll keep being straight with you.</p>
              </div>
            )}
          </Card>

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="font-bold">A typical week</h2>
              <Badge tone="accent">{preview.week.phase} phase</Badge>
            </div>
            <Card className="divide-y divide-line p-0">
              {Array.from({ length: 7 }, (_, i) => addDays(preview.week.start, i)).map((d) => {
                const ss = preview.sessions.filter((s) => s.date === d);
                return (
                  <div key={d} className="flex gap-3 px-3 py-2 text-sm">
                    <span className="w-10 font-semibold">{DAY_SHORT[dayIndex(d)]}</span>
                    <span className="flex-1 text-muted">
                      {ss.length ? ss.map((s) => `${describeSession(s, p).title} ${fmtMin(s.durationMin)}`).join(" + ") : "Rest"}
                    </span>
                  </div>
                );
              })}
            </Card>
          </div>
          <Button className="w-full text-lg" onClick={finish}>
            {data.profile ? "Rebuild my plan" : "Build my plan"}
          </Button>
          {feasibility.verdict !== "good" && (
            <Button kind="secondary" className="w-full" onClick={() => setStep(1)}>
              Adjust my race or goal
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
