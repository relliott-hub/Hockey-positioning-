# Steady: endurance training for busy parents

A marathon / 70.3 / Ironman training app built around the hours a parent actually has. Tell it your race, your fitness and your real weekly schedule; it builds a science-backed plan that fits, and reshuffles itself when the week blows up.

This is the v1 MVP: single user, no accounts, data stored in the browser (localStorage).

## Run it

```bash
cd endurance
npm install
npm run dev        # http://localhost:3000
npm test           # plan-engine tests (vitest)
npm run lint && npm run typecheck
```

Demo tip: add `?today=2027-01-06` to any URL to pretend it's another day (kept for the browser session; `?today=real` resets). Handy for seeing reschedules, the "been away" rebuild, and later phases without waiting.

## What's in v1

| Brief feature | Where |
|---|---|
| Constraint-first onboarding (race, fitness, per-day minutes, long-session days, pool days, gear, weakest discipline, zones) | `app/onboarding` |
| Honest feasibility check, with what your time *does* support | `lib/engine/feasibility.ts` |
| Rule-based season: base → build → peak → taper → race → recovery | `lib/engine/periodization.ts` |
| Weekly schedule placed on your real days, key sessions first | `lib/engine/weekBuilder.ts` |
| Skip, "today went sideways", "I only have 30 min", move, make it easy, been away → rebuild | `lib/engine/reschedule.ts` |
| Workout cards with steps, zones (RPE, HR or pace) and a "why this works" note | `lib/content/workouts.ts` |
| Strength (2×/week in base/build) and rotating mobility routines | same |
| Logging (done / partly / skipped + optional minutes, km, RPE), adherence per week and block, volume chart, week streak | `lib/engine/stats.ts`, `app/progress` |
| Readiness check-in that can suggest easier, shorter or rest | `lib/engine/readiness.ts` |
| Evidence page with sources and an honest evidence-strength label | `lib/content/science.ts`, `app/science` |

## Rules the engine follows

- **80/20:** hard minutes are capped at 20% of endurance time every week (most weeks land well under).
- **Progression:** load weeks grow ~7%, never more than 10%. Every 4th week is a cutback at ~70% (every 3rd at age 45+). Long runs grow ≤15 min/week and long rides ≤30 min/week, from your current longest.
- **Taper:** ~75% then ~55% of your biggest week (one 65% week for a 70.3), intensity kept.
- **Minimum effective dose:** peak weeks target the time a goal needs (e.g. ~5 h for a marathon finish), capped at the time you have. Never more.
- **Rescheduling:** nothing ever gets longer and missed volume is never stacked. A skipped key session moves into a slot held by lower-priority work (which is "let go" and never counted against you); otherwise it's dropped, no guilt. Hard days are kept apart where possible.
- **Time away:** history stays honest (unlogged sessions show as skipped). The plan restarts at 95/80/65/50% of your recent real volume depending on days off, with an easy re-entry week, and still lands on race day.

All numbers live in `lib/engine/raceConfig.ts` and `lib/engine/periodization.ts`, so they can be tuned without touching screens. `tests/engine.test.ts` pins the rules above.

## Known limits / next steps

- Durations are time-based; no pace or power targets computed from test results yet.
- Single device. Export a JSON backup from Settings.
- Later phases (per the brief): accounts and sync, Strava/Garmin import, AI plan tuning, native apps.
