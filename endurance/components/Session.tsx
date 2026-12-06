"use client";

import { useState } from "react";
import { describeSession } from "@/lib/content/workouts";
import { addDays, DAY_SHORT, dayIndex, fmtMin, mondayOf, prettyDate } from "@/lib/engine/dates";
import { logSession, makeEasy, moveSession, shortenSession, skipSession, undoLog } from "@/lib/engine/reschedule";
import type { Session } from "@/lib/engine/types";
import { useStore } from "@/lib/store";
import { Badge, Button, Chip, SPORT_COLOR, SPORT_ICON } from "./ui";

const STATUS_LABEL: Record<Session["status"], string> = {
  planned: "",
  done: "Done",
  partial: "Partly done",
  skipped: "Skipped",
  removed: "Let go",
};

export function SessionRow({ s, onOpen }: { s: Session; onOpen?: () => void }) {
  const { data } = useStore();
  const card = describeSession(s, data.profile!);
  const faded = s.status === "removed" || s.status === "skipped";
  return (
    <button
      onClick={onOpen}
      className={`flex w-full items-center gap-3 rounded-xl border border-line bg-white p-3 text-left transition hover:border-accent ${faded ? "opacity-55" : ""}`}
    >
      <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: SPORT_COLOR[s.sport] }} aria-hidden />
      <span className="text-xl" aria-hidden>
        {SPORT_ICON[s.sport]}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-semibold ${s.status === "removed" ? "line-through" : ""}`}>{card.title}</span>
        <span className="block text-sm text-muted">
          {fmtMin(s.durationMin)}
          {s.addOn ? " · add-on" : ""}
          {s.shortened ? " · shortened" : ""}
          {s.easyOverride ? " · made easy" : ""}
          {s.log?.source === "strava" ? " · via Strava" : ""}
        </span>
      </span>
      {s.extra && <Badge>Extra</Badge>}
      {s.priority === "key" && s.status === "planned" && <Badge tone="key">Key</Badge>}
      {s.status !== "planned" && (
        <Badge tone={s.status === "done" ? "accent" : s.status === "partial" ? "warn" : "neutral"}>
          {s.status === "done" ? "✓ " : ""}
          {STATUS_LABEL[s.status]}
        </Badge>
      )}
    </button>
  );
}

type Panel = null | "short" | "move" | "details";

export function SessionDetail({ s, showDate = false }: { s: Session; showDate?: boolean }) {
  const { data, setPlan, apply, today } = useStore();
  const profile = data.profile!;
  const plan = data.plan!;
  const card = describeSession(s, profile);
  const [panel, setPanel] = useState<Panel>(null);
  const [actual, setActual] = useState<string>("");
  const [dist, setDist] = useState<string>("");
  const [rpe, setRpe] = useState<number | undefined>();

  const open = s.status === "planned";
  const isPast = s.date < today;
  const shortOptions = [20, 30, 45, 60].filter((m) => m < s.durationMin);

  const done = (status: "done" | "partial") => {
    setPlan(logSession(plan, s.id, status, {}), status === "done" ? "Nice work. Logged." : "Logged as partly done. Some is always better than none.");
    setActual(String(status === "done" ? s.durationMin : Math.round(s.durationMin / 2)));
    setPanel("details");
  };

  const saveDetails = () => {
    const status = s.status === "partial" ? "partial" : "done";
    setPlan(
      logSession(plan, s.id, status, {
        actualMin: actual ? Number(actual) : undefined,
        distanceKm: dist ? Number(dist) : undefined,
        rpe,
      }),
      "Details saved.",
    );
    setPanel(null);
  };

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(s.date), i)).filter(
    (d) => d !== s.date && d >= today && d < plan.raceDate && profile.availability[dayIndex(d)].minutes > 0,
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="mt-1 h-12 w-1.5 shrink-0 rounded-full" style={{ background: SPORT_COLOR[s.sport] }} aria-hidden />
        <div className="flex-1">
          {showDate && <p className="text-sm text-muted">{prettyDate(s.date)}</p>}
          <h3 className="text-xl font-bold leading-tight">{card.title}</h3>
          <p className="text-muted">
            {fmtMin(s.durationMin)}
            {s.shortened && ` (short version of ${fmtMin(s.plannedMin)})`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {s.priority === "key" && <Badge tone="key">Key session</Badge>}
            {card.principle && <Badge tone="accent">{card.principle}</Badge>}
            {s.status !== "planned" && <Badge tone={s.status === "done" ? "accent" : "neutral"}>{STATUS_LABEL[s.status]}</Badge>}
          </div>
        </div>
      </div>

      {s.note && <p className="rounded-xl bg-stone-100 px-3 py-2 text-sm text-muted">{s.note}</p>}

      <ol className="space-y-2">
        {card.steps.map((step, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-snug">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      {card.zones.length > 0 && (
        <div className="space-y-1 rounded-xl border border-line bg-white p-3 text-sm">
          {card.zones.map((z) => (
            <p key={z.zone}>
              <span className="font-semibold capitalize">{z.zone}:</span> <span className="text-muted">{z.text}</span>
            </p>
          ))}
        </div>
      )}

      <details className="rounded-xl bg-accent-soft p-3 text-sm" open={s.priority === "key"}>
        <summary className="cursor-pointer font-semibold text-accent">Why this works</summary>
        <p className="mt-2 leading-relaxed">{card.why}</p>
      </details>

      {s.log && (
        <p className="text-sm text-muted">
          Logged: {fmtMin(s.log.actualMin)}
          {s.log.distanceKm ? ` · ${s.log.distanceKm} km` : ""}
          {s.log.rpe ? ` · effort ${s.log.rpe}/10` : ""}
          {s.log.source === "strava" ? " · from Strava" : ""}
        </p>
      )}

      {open && s.kind !== "race" && (
        <div className="space-y-3">
          <Button className="w-full text-lg" onClick={() => done("done")}>
            ✓ Done
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button kind="secondary" onClick={() => done("partial")}>
              Partly done
            </Button>
            <Button kind="secondary" onClick={() => apply(skipSession(plan, profile, s.id, today))}>
              Skip
            </Button>
            {!isPast && shortOptions.length > 0 && (
              <Button kind="secondary" onClick={() => setPanel(panel === "short" ? null : "short")}>
                Short on time
              </Button>
            )}
            {!isPast && weekDays.length > 0 && (
              <Button kind="secondary" onClick={() => setPanel(panel === "move" ? null : "move")}>
                Move
              </Button>
            )}
          </div>
          {s.hardMin > 0 && !isPast && (
            <Button kind="ghost" className="w-full" onClick={() => apply(makeEasy(plan, s.id))}>
              Feeling flat? Make it all easy
            </Button>
          )}
        </div>
      )}

      {s.kind === "race" && open && (
        <Button className="w-full text-lg" onClick={() => done("done")}>
          🏁 I finished!
        </Button>
      )}

      {panel === "short" && open && (
        <div className="rounded-xl border border-line bg-white p-3">
          <p className="mb-2 text-sm font-semibold">How much time do you have?</p>
          <div className="flex flex-wrap gap-2">
            {shortOptions.map((m) => (
              <Chip
                key={m}
                onClick={() => {
                  apply(shortenSession(plan, profile, s.id, m));
                  setPanel(null);
                }}
              >
                {m} min
              </Chip>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">You'll get the highest-value version that fits. Nothing gets added to later days.</p>
        </div>
      )}

      {panel === "move" && open && (
        <div className="rounded-xl border border-line bg-white p-3">
          <p className="mb-2 text-sm font-semibold">Move to which day?</p>
          <div className="space-y-2">
            {weekDays.map((d) => {
              const there = plan.sessions.filter((x) => x.date === d && x.status === "planned" && x.sport !== "mobility" && x.sport !== "strength");
              return (
                <button
                  key={d}
                  onClick={() => {
                    apply(moveSession(plan, profile, s.id, d));
                    setPanel(null);
                  }}
                  className="flex min-h-12 w-full items-center justify-between rounded-lg border border-line px-3 text-left hover:border-accent"
                >
                  <span className="font-medium">{prettyDate(d)}</span>
                  <span className="text-sm text-muted">
                    {there.length ? there.map((x) => describeSession(x, profile).title).join(", ") : "Free"} · {fmtMin(profile.availability[dayIndex(d)].minutes)} window
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(s.status === "done" || s.status === "partial") && panel === "details" && (
        <div className="space-y-3 rounded-xl border border-line bg-white p-3">
          <p className="text-sm font-semibold">Add details (optional)</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">
              Minutes
              <input inputMode="numeric" value={actual} onChange={(e) => setActual(e.target.value.replace(/[^0-9]/g, ""))} className="mt-1 w-full rounded-lg border border-line px-3 py-2" />
            </label>
            <label className="text-sm">
              Distance (km)
              <input inputMode="decimal" value={dist} onChange={(e) => setDist(e.target.value.replace(/[^0-9.]/g, ""))} className="mt-1 w-full rounded-lg border border-line px-3 py-2" />
            </label>
          </div>
          <div>
            <p className="mb-1 text-sm">How hard did it feel? (1 = very easy, 10 = max)</p>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <Chip key={n} active={rpe === n} onClick={() => setRpe(n)} className="min-w-11 px-0">
                  {n}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={saveDetails}>
              Save
            </Button>
            <Button kind="secondary" onClick={() => setPanel(null)}>
              Skip
            </Button>
          </div>
        </div>
      )}

      {!open && s.status !== "removed" && panel !== "details" && (
        <button className="min-h-11 text-sm font-medium text-accent underline" onClick={() => setPlan(undoLog(plan, s.id), "Undone.")}>
          Undo
        </button>
      )}
    </div>
  );
}


export function DayLabel({ date, today }: { date: string; today: string }) {
  const label = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : `${DAY_SHORT[dayIndex(date)]}`;
  return <span>{label}</span>;
}
