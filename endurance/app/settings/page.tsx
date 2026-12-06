"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StravaCard } from "@/components/Strava";
import { Button, Card, Chip, SectionTitle } from "@/components/ui";
import { rebuildFromToday } from "@/lib/engine/reschedule";
import type { ZoneMethod } from "@/lib/engine/types";
import { useStore } from "@/lib/store";

export default function Settings() {
  const { data, today, apply, updatePrefs, reset, setToast } = useStore();
  const router = useRouter();
  const p = data.profile!;
  const [away, setAway] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `steady-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>

      <StravaCard />

      <SectionTitle>Been away?</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm">Sick kids, travel, a brutal stretch at work. Tell us roughly how long and we'll rebuild from today. You'll ease back in; nothing gets piled on.</p>
        <div className="flex flex-wrap gap-2">
          {[3, 5, 7, 10, 14, 21].map((d) => (
            <Chip key={d} active={away === d} onClick={() => setAway(d)}>
              {d === 21 ? "3+ weeks" : d === 7 ? "1 week" : d === 14 ? "2 weeks" : `${d} days`}
            </Chip>
          ))}
        </div>
        <Button
          className="w-full"
          disabled={away === null}
          onClick={() => {
            apply(rebuildFromToday(data.plan!, p, today, "Time away", away!));
            router.push("/today");
          }}
        >
          Rebuild from today
        </Button>
      </Card>

      <SectionTitle>Plan</SectionTitle>
      <Card className="space-y-3">
        <Link href="/onboarding" className="block min-h-11 rounded-xl border border-line px-4 py-3 font-semibold hover:border-accent">
          Change race, goal or weekly schedule →
        </Link>
        <div>
          <p className="mb-2 text-sm font-semibold">Describe effort by</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["rpe", "Feel (RPE)"],
                ["hr", "Heart rate"],
                ["pace", "Pace"],
              ] as [ZoneMethod, string][]
            ).map(([v, l]) => (
              <Chip
                key={v}
                active={p.zones.method === v}
                onClick={() => {
                  // Display-only: changes how workouts are described, not the plan.
                  updatePrefs({ zones: { ...p.zones, method: v } });
                  setToast("Effort descriptions updated.");
                }}
              >
                {l}
              </Chip>
            ))}
          </div>
        </div>
      </Card>

      <SectionTitle>Your data</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-muted">Everything is stored on this device only. Export a backup if you switch phones.</p>
        <Button kind="secondary" className="w-full" onClick={exportData}>
          Export backup (JSON)
        </Button>
        {confirmReset ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-red-700">This deletes your plan and all your logged sessions on this device. Sure?</p>
            <div className="flex gap-2">
              <Button
                kind="danger"
                className="flex-1"
                onClick={() => {
                  reset();
                  router.replace("/onboarding");
                }}
              >
                Yes, start over
              </Button>
              <Button kind="secondary" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button kind="danger" className="w-full" onClick={() => setConfirmReset(true)}>
            Start over
          </Button>
        )}
      </Card>

      <Link href="/science" className="block py-2 text-sm text-accent underline">
        The science behind the plan
      </Link>
    </div>
  );

}
