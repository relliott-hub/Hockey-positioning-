"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { localToday } from "./engine/dates";
import { generatePlan } from "./engine/plan";
import { rebuildFromToday } from "./engine/reschedule";
import { addDays } from "./engine/dates";
import { stravaActivities, StravaError, STRAVA_ERRORS } from "./strava/client";
import { applyActivities } from "./strava/import";
import type { ChangeResult, Checkin, DateStr, Plan, Profile } from "./engine/types";

// v1 persistence: one user, localStorage. The shape is versioned so a later
// migration to accounts/cloud sync can read it.

const KEY = "steady.v1";

export interface AppData {
  version: 1;
  profile?: Profile;
  plan?: Plan;
  checkins: Record<DateStr, Checkin>;
  strava?: { importedIds: string[]; lastSync?: string };
}

interface Store {
  ready: boolean;
  data: AppData;
  today: DateStr;
  toast: string | null;
  setToast: (m: string | null) => void;
  setPlan: (p: Plan, message?: string) => void;
  /** Apply a reschedule result and show its message. */
  apply: (r: ChangeResult) => void;
  saveProfile: (p: Profile) => void;
  saveCheckin: (c: Checkin) => void;
  /** Change display-only preferences without rebuilding the plan. */
  updatePrefs: (p: Partial<Pick<Profile, "zones">>) => void;
  reset: () => void;
  /** Pull activities from Strava and match them to the plan. Returns a status line. */
  syncStrava: (opts?: { quiet?: boolean }) => Promise<string>;
  replaceData: (d: AppData) => void;
}

const Ctx = createContext<Store | null>(null);
const EMPTY: AppData = { version: 1, checkins: {} };

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as AppData;
    return parsed.version === 1 ? { ...EMPTY, ...parsed } : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** "Today", overridable for demos and testing with ?today=YYYY-MM-DD (kept for the session). */
function resolveToday(): DateStr {
  try {
    const q = new URLSearchParams(window.location.search).get("today");
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) sessionStorage.setItem("steady.today", q);
    if (q === "real") sessionStorage.removeItem("steady.today");
    return sessionStorage.getItem("steady.today") ?? localToday();
  } catch {
    return localToday();
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData>(EMPTY);
  const [today, setToday] = useState<DateStr>("");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    // Hydrate from localStorage once, on the client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(load());
    setToday(resolveToday());
    setReady(true);
  }, []);

  const persist = useCallback((d: AppData) => {
    setData(d);
    try {
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, []);

  const store = useMemo<Store>(
    () => ({
      ready,
      data,
      today,
      toast,
      setToast,
      setPlan: (plan, message) => {
        persist({ ...data, plan });
        if (message) setToast(message);
      },
      apply: (r) => {
        persist({ ...data, plan: r.plan });
        if (r.message) setToast(r.message);
      },
      saveProfile: (profile) => {
        // Editing an existing plan keeps history and rebuilds from today.
        if (data.plan && data.profile) {
          const r = rebuildFromToday(data.plan, profile, today, "Plan settings changed");
          persist({ ...data, profile, plan: r.plan });
          setToast(r.message);
        } else {
          persist({ ...data, profile, plan: generatePlan(profile, today) });
        }
      },
      updatePrefs: (prefs) => data.profile && persist({ ...data, profile: { ...data.profile, ...prefs } }),
      saveCheckin: (c) => persist({ ...data, checkins: { ...data.checkins, [c.date]: c } }),
      reset: () => persist(EMPTY),
      syncStrava: async ({ quiet } = {}) => {
        if (!data.plan) return "";
        const from = data.plan.sessions.reduce((m, x) => (x.date < m ? x.date : m), data.plan.startDate);
        const since = data.strava?.lastSync ? addDays(data.strava.lastSync.slice(0, 10), -3) : from;
        try {
          const acts = await stravaActivities(since < from ? from : since);
          const imported = data.strava?.importedIds ?? [];
          const r = applyActivities(data.plan, acts, imported, today);
          persist({
            ...data,
            plan: r.plan,
            strava: { importedIds: [...imported, ...r.importedIds], lastSync: new Date().toISOString() },
          });
          const msg =
            r.matched + r.extras === 0
              ? "Strava is up to date."
              : `From Strava: ${r.matched} session${r.matched === 1 ? "" : "s"} logged${r.extras ? `, plus ${r.extras} extra` : ""}. Nice work.`;
          if (!quiet || r.matched + r.extras > 0) setToast(msg);
          return msg;
        } catch (e) {
          const msg = STRAVA_ERRORS[e instanceof StravaError ? e.code : "strava_error"] ?? STRAVA_ERRORS.strava_error;
          if (!quiet) setToast(msg);
          return msg;
        }
      },
      replaceData: (d) => persist(d),
    }),
    [ready, data, today, toast, persist],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}
