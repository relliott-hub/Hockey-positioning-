import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, unseal } from "@/lib/strava/server";

export async function POST(req: NextRequest) {
  const t = unseal(req.cookies.get(COOKIE)?.value);
  if (t) {
    // Revoke on Strava's side too; ignore failures (the token may already be dead).
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: { Authorization: `Bearer ${t.access_token}` },
      cache: "no-store",
    }).catch(() => undefined);
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete({ name: COOKIE, path: "/api/strava" });
  return res;
}
