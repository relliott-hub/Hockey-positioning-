import type { ImportedActivity } from "./import";

export interface StravaStatus {
  configured: boolean;
  connected: boolean;
}

export async function stravaStatus(): Promise<StravaStatus> {
  try {
    const r = await fetch("/api/strava/status", { cache: "no-store" });
    if (!r.ok) return { configured: false, connected: false };
    return r.json();
  } catch {
    return { configured: false, connected: false };
  }
}

export class StravaError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export async function stravaActivities(after: string): Promise<ImportedActivity[]> {
  const r = await fetch(`/api/strava/activities?after=${after}`, { cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new StravaError(j.error ?? "strava_error");
  return j.activities;
}

export async function stravaDisconnect(): Promise<void> {
  await fetch("/api/strava/disconnect", { method: "POST" });
}

export function connectUrl(returnTo: "/settings" | "/onboarding" | "/today") {
  return `/api/strava/connect?return=${encodeURIComponent(returnTo)}`;
}

export const STRAVA_ERRORS: Record<string, string> = {
  not_connected: "Strava isn't connected.",
  reconnect: "Strava needs you to reconnect.",
  rate_limited: "Strava is busy right now. Try again in 15 minutes.",
  strava_error: "Couldn't reach Strava. Try again shortly.",
};
