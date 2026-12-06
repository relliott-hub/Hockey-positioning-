import { NextResponse, type NextRequest } from "next/server";
import { mapActivity, type StravaActivity } from "@/lib/strava/import";
import { COOKIE, freshTokens, setTokenCookie, unseal } from "@/lib/strava/server";

// Returns the athlete's activities since ?after=YYYY-MM-DD, already mapped to
// the app's simple shape. Up to 400 activities per call (4 pages).
export async function GET(req: NextRequest) {
  const stored = unseal(req.cookies.get(COOKIE)?.value);
  if (!stored) return NextResponse.json({ error: "not_connected" }, { status: 401 });
  const after = req.nextUrl.searchParams.get("after");
  const afterEpoch = after && /^\d{4}-\d{2}-\d{2}$/.test(after) ? Math.floor(Date.parse(`${after}T00:00:00Z`) / 1000) - 86400 : 0;

  let tokens;
  let refreshed = false;
  try {
    ({ tokens, refreshed } = await freshTokens(stored));
  } catch {
    const res = NextResponse.json({ error: "reconnect" }, { status: 401 });
    res.cookies.delete({ name: COOKIE, path: "/api/strava" });
    return res;
  }

  const all: StravaActivity[] = [];
  for (let page = 1; page <= 4; page++) {
    const r = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${afterEpoch}&per_page=100&page=${page}`, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      cache: "no-store",
    });
    if (r.status === 429) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    if (r.status === 401) {
      const res = NextResponse.json({ error: "reconnect" }, { status: 401 });
      res.cookies.delete({ name: COOKIE, path: "/api/strava" });
      return res;
    }
    if (!r.ok) return NextResponse.json({ error: "strava_error" }, { status: 502 });
    const batch = (await r.json()) as StravaActivity[];
    all.push(...batch);
    if (batch.length < 100) break;
  }

  const res = NextResponse.json({ activities: all.map(mapActivity) });
  if (refreshed) setTokenCookie(res, req, tokens);
  return res;
}
