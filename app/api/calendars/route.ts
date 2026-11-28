import { NextResponse } from "next/server";
import { getGoogleAccessToken } from "@/lib/google/access-token";
import { getUserGoogleAccessToken } from "@/lib/google/calendar-server.ts";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const access = await getUserGoogleAccessToken({
    authClient: supabase,
    loadRefreshToken: async (userId) => {
      const { data, error } = await createAdminClient()
        .from("profiles")
        .select("google_refresh_token")
        .eq("id", userId)
        .maybeSingle();
      return { refreshToken: data?.google_refresh_token ?? null, error };
    },
    refreshAccessToken: getGoogleAccessToken,
  });
  if (!access.ok) {
    return NextResponse.json(
      { error: access.message, code: access.code },
      { status: access.status },
    );
  }

  try {
    const response = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", {
      headers: { Authorization: `Bearer ${access.accessToken}` },
      cache: "no-store",
    });

    if (!response.ok) {
      const reconnect = response.status === 401;
      return NextResponse.json(
        {
          error: "Could not fetch Google calendars.",
          code: reconnect ? "google_reconnect_required" : "google_calendar_unavailable",
        },
        {
          status: reconnect ? 401 : 502,
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }

    const data = await response.json();
    return NextResponse.json(
      { items: data.items ?? [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Could not access Google calendars.", code: "google_calendar_unavailable" },
      { status: 502, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
