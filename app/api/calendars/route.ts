import { NextResponse } from "next/server";
import { getGoogleAccessToken } from "@/lib/google/access-token";
import { CalendarListError, fetchGoogleCalendars } from "@/lib/google/calendar-list";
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
    return NextResponse.json(
      { items: await fetchGoogleCalendars(access.accessToken) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    const reconnect = error instanceof CalendarListError && error.needsReconnect;
    return NextResponse.json(
      {
        error: "Could not access Google calendars.",
        code: reconnect ? "google_reconnect_required" : "google_calendar_unavailable",
      },
      {
        status: reconnect ? 401 : 502,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }
}
