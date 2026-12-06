import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

// Strava OAuth for a database-free app. Tokens live in one httpOnly cookie,
// encrypted with AES-256-GCM using a key derived from the client secret, so
// neither the browser's JavaScript nor anyone reading the cookie can use them.
//
// Required env vars (from https://www.strava.com/settings/api):
//   STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET
// Optional: STRAVA_TOKEN_KEY to use a separate encryption secret.

export const COOKIE = "steady_strava";
export const STATE_COOKIE = "steady_strava_state";
const TOKEN_URL = "https://www.strava.com/oauth/token";

export interface Tokens {
  access_token: string;
  refresh_token: string;
  expires_at: number; // epoch seconds
  athlete_id?: number;
}

export function config() {
  const id = process.env.STRAVA_CLIENT_ID;
  const secret = process.env.STRAVA_CLIENT_SECRET;
  return id && secret ? { id, secret } : null;
}

function key(): Buffer {
  const c = config();
  const base = process.env.STRAVA_TOKEN_KEY ?? c?.secret ?? "";
  return createHash("sha256").update(`steady:${base}`).digest();
}

export function seal(t: Tokens): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(t), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function unseal(v: string | undefined): Tokens | null {
  if (!v) return null;
  try {
    const [iv, tag, body] = v.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString("utf8"));
  } catch {
    return null;
  }
}

export function setTokenCookie(res: NextResponse, req: NextRequest, t: Tokens) {
  res.cookies.set(COOKIE, seal(t), {
    httpOnly: true,
    secure: req.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/strava",
    maxAge: 60 * 60 * 24 * 180,
  });
}

export async function exchange(params: Record<string, string>): Promise<Tokens> {
  const c = config();
  if (!c) throw new Error("Strava is not configured");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, ...params }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Strava token exchange failed (${res.status})`);
  const j = await res.json();
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, athlete_id: j.athlete?.id };
}

/** Valid access token, refreshing if it expires within 5 minutes. */
export async function freshTokens(t: Tokens): Promise<{ tokens: Tokens; refreshed: boolean }> {
  if (t.expires_at - 300 > Date.now() / 1000) return { tokens: t, refreshed: false };
  const n = await exchange({ grant_type: "refresh_token", refresh_token: t.refresh_token });
  return { tokens: { ...n, athlete_id: n.athlete_id ?? t.athlete_id }, refreshed: true };
}
