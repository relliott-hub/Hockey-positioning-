import { NextResponse, type NextRequest } from "next/server";
import { config, COOKIE, unseal } from "@/lib/strava/server";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    configured: !!config(),
    connected: !!unseal(req.cookies.get(COOKIE)?.value),
  });
}
