import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { config, STATE_COOKIE } from "@/lib/strava/server";

// Starts Strava OAuth. Read-only scopes: we only ever read activities.
export async function GET(req: NextRequest) {
  const c = config();
  if (!c) return NextResponse.redirect(new URL("/settings?strava=not_configured", req.url));
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://www.strava.com/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: new URL("/api/strava/callback", req.url).toString(),
    response_type: "code",
    approval_prompt: "auto",
    scope: "read,activity:read_all",
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  // Only known in-app paths are allowed as return targets.
  const ret = req.nextUrl.searchParams.get("return");
  const safe = ret === "/onboarding" || ret === "/today" ? ret : "/settings";
  res.cookies.set(STATE_COOKIE, `${state}|${safe}`, { httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", path: "/api/strava", maxAge: 600 });
  return res;
}
