"use client";

import { useState } from "react";
import { fmtMin, prettyDate } from "@/lib/engine/dates";
import type { VolumeSport, WeekVolume } from "@/lib/engine/stats";

// Stacked weekly volume by sport. Fixed series order (swim, bike, run,
// strength) so a sport keeps its colour whatever is shown. Legend always on;
// a table view provides the non-colour path to the numbers.

const SERIES: { key: VolumeSport; label: string; color: string }[] = [
  { key: "swim", label: "Swim", color: "var(--swim)" },
  { key: "bike", label: "Bike", color: "var(--bike)" },
  { key: "run", label: "Run", color: "var(--run)" },
  { key: "strength", label: "Strength & mobility", color: "var(--strength)" },
];

export function VolumeChart({ weeks, mode, sports }: { weeks: WeekVolume[]; mode: "actual" | "planned"; sports: VolumeSport[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const series = SERIES.filter((s) => sports.includes(s.key));
  const totals = weeks.map((w) => series.reduce((a, s) => a + w[mode][s.key], 0));
  const max = Math.max(60, ...totals);
  const H = 160;
  const h = hover ?? weeks.length - 1;

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
            {s.label}
          </span>
        ))}
      </div>

      {table ? (
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th className="py-1 font-medium">Week of</th>
              {series.map((s) => (
                <th key={s.key} className="py-1 text-right font-medium">
                  {s.label.split(" ")[0]}
                </th>
              ))}
              <th className="py-1 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w, i) => (
              <tr key={w.monday} className="border-t border-line">
                <td className="py-1">{prettyDate(w.monday).slice(4)}</td>
                {series.map((s) => (
                  <td key={s.key} className="py-1 text-right tabular-nums">
                    {Math.round(w[mode][s.key])}
                  </td>
                ))}
                <td className="py-1 text-right font-semibold tabular-nums">{Math.round(totals[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <p className="mb-1 h-5 text-sm" aria-live="polite">
            {weeks[h] && (
              <>
                <span className="font-semibold">Week of {prettyDate(weeks[h].monday).slice(4)}:</span> {fmtMin(totals[h])}
                <span className="text-muted">
                  {" "}
                  ({series
                    .filter((s) => weeks[h][mode][s.key] > 0)
                    .map((s) => `${s.label.split(" ")[0].toLowerCase()} ${Math.round(weeks[h][mode][s.key])}`)
                    .join(", ") || "nothing yet"}
                  )
                </span>
              </>
            )}
          </p>
          <div className="relative border-b border-line" style={{ height: H }} onMouseLeave={() => setHover(null)}>
            {[0.5, 1].map((f) => (
              <div key={f} className="absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: H * f - 1 }}>
                <span className="absolute -top-4 right-0 text-[10px] text-muted">{fmtMin(max * f)}</span>
              </div>
            ))}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {weeks.map((w, i) => (
                <button
                  key={w.monday}
                  className="flex h-full flex-1 flex-col-reverse items-stretch gap-[2px] focus:outline-none"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onClick={() => setHover(i)}
                  aria-label={`Week of ${prettyDate(w.monday)}: ${fmtMin(totals[i])}`}
                >
                  {series.map((s, si) => {
                    const v = w[mode][s.key];
                    if (v <= 0) return null;
                    const isTop = series.slice(si + 1).every((x) => w[mode][x.key] <= 0);
                    return (
                      <span
                        key={s.key}
                        className={`block w-full ${isTop ? "rounded-t-[4px]" : ""}`}
                        style={{ height: Math.max(2, (v / max) * H - 2), background: s.color, opacity: hover === null || hover === i ? 1 : 0.45 }}
                      />
                    );
                  })}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted">
            <span>{weeks[0] && prettyDate(weeks[0].monday).slice(4)}</span>
            <span>{weeks.at(-1) && prettyDate(weeks.at(-1)!.monday).slice(4)}</span>
          </div>
        </>
      )}
      <button className="mt-2 min-h-11 text-sm font-medium text-accent underline" onClick={() => setTable(!table)}>
        {table ? "Show chart" : "Show as table"}
      </button>
    </div>
  );
}
