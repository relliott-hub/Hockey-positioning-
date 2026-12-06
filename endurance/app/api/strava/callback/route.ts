import { NextResponse, type NextRequest } from "next/server";
import { exchange, setTokenCookie, STATE_COOKIE } from "@/lib/strava/server";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const [state, returnTo = "/settings"] = (req.cookies.get(STATE_COOKIE)?.value ?? "").split("|");
  const back = (status: string) => {
    const res = NextResponse.redirect(new URL(`${returnTo}?strava=${status}`, req.url));
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/strava" });
    return res;
  };
  if (q.get("error")) return back("denied");
  if (!state || state !== q.get("state")) return back("error");
  // The athlete can untick activity access on Strava's consent screen.
  if (!(q.get("scope") ?? "").includes("activity:read")) return back("no_activity_scope");
  try {
    const tokens = await exchange({ code: q.get("code") ?? "", grant_type: "authorization_code" });
    const res = back("connected");
    setTokenCookie(res, req, tokens);
    return res;
  } catch {
    return back("error");
  }
}
