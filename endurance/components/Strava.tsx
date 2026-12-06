"use client";

import { useEffect, useState } from "react";
import { connectUrl, stravaDisconnect, stravaStatus, type StravaStatus } from "@/lib/strava/client";
import { useStore } from "@/lib/store";
import { Button, Card } from "./ui";

// Note: before a public launch, swap this for Strava's official
// "Connect with Strava" button asset (Strava brand guidelines require it).
const STRAVA_ORANGE = "#FC4C02";

export function useStravaStatus() {
  const [status, setStatus] = useState<StravaStatus | null>(null);
  useEffect(() => {
    let live = true;
    stravaStatus().then((s) => live && setStatus(s));
    return () => {
      live = false;
    };
  }, []);
  return [status, setStatus] as const;
}

export function ConnectStravaButton({ returnTo, label = "Connect with Strava" }: { returnTo: "/settings" | "/onboarding" | "/today"; label?: string }) {
  return (
    <a
      href={connectUrl(returnTo)}
      className="flex min-h-12 w-full items-center justify-center rounded-xl px-4 py-3 font-semibold text-white"
      style={{ background: STRAVA_ORANGE }}
    >
      {label}
    </a>
  );
}

const CALLBACK_MESSAGES: Record<string, string> = {
  connected: "Strava connected. Syncing your recent sessions…",
  denied: "No problem. You can connect Strava any time.",
  no_activity_scope: "Strava connected without activity access, so there's nothing to sync. Reconnect and leave “View data about your activities” ticked.",
  error: "Something went wrong connecting to Strava. Please try again.",
  not_configured: "Strava sync isn't set up on this server yet.",
};

/** Reads ?strava=... after the OAuth round trip, shows a message, and kicks off the first sync. */
export function useStravaCallback(onConnected?: () => void) {
  const { setToast } = useStore();
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("strava");
    if (!q) return;
    setToast(CALLBACK_MESSAGES[q] ?? null);
    window.history.replaceState(null, "", window.location.pathname);
    if (q === "connected") onConnected?.();
    // Runs once after redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function StravaCard() {
  const { data, syncStrava, setToast } = useStore();
  const [status, setStatus] = useStravaStatus();
  const [busy, setBusy] = useState(false);

  const sync = async () => {
    setBusy(true);
    await syncStrava();
    setBusy(false);
  };
  useStravaCallback(() => {
    setStatus((s) => (s ? { ...s, connected: true } : s));
    void sync();
  });

  if (!status || !status.configured) return null;
  const last = data.strava?.lastSync;
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-semibold">Strava</p>
        <span className="text-xs text-muted">{status.connected ? "Connected" : "Not connected"}</span>
      </div>
      {status.connected ? (
        <>
          <p className="text-sm text-muted">
            Runs, rides, swims and strength sessions you record on Strava are logged here automatically when you open the app.
            {last && ` Last synced ${new Date(last).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}.`}
          </p>
          <Button className="w-full" onClick={sync} disabled={busy}>
            {busy ? "Syncing…" : "Sync now"}
          </Button>
          <button
            className="min-h-11 text-sm text-muted underline"
            onClick={async () => {
              await stravaDisconnect();
              setStatus({ ...status, connected: false });
              setToast("Strava disconnected. Sessions already logged stay logged.");
            }}
          >
            Disconnect Strava
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">Already record on a watch or phone? Connect Strava and your sessions log themselves. Read-only: we never post anything.</p>
          <ConnectStravaButton returnTo="/settings" />
        </>
      )}
    </Card>
  );
}

/** Quiet background sync when the app opens, at most every 10 minutes. */
export function useAutoSync() {
  const { data, ready, syncStrava } = useStore();
  const [status] = useStravaStatus();
  const last = data.strava?.lastSync;
  useEffect(() => {
    if (!ready || !status?.connected || !data.plan) return;
    if (last && Date.now() - Date.parse(last) < 10 * 60 * 1000) return;
    void syncStrava({ quiet: true });
    // Only re-run when connection status resolves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, status?.connected]);
}
