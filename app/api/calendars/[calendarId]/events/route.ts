import { NextResponse, type NextRequest } from "next/server";
import { getGoogleAccessToken } from "@/lib/google/access-token";
import { fetchCalendarEvents, CalendarEventsError } from "@/lib/google/calendar-events.ts";
import { getUserGoogleAccessToken } from "@/lib/google/calendar-server.ts";
import { getWeekRange } from "@/lib/google/calendar-time.ts";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type RouteContext = { params: Promise<{ calendarId: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { calendarId } = await params;
  const weekStart = request.nextUrl.searchParams.get("weekStart");
  const timeZone = request.nextUrl.searchParams.get("timeZone");

  if (!calendarId || !weekStart || !timeZone || timeZone.length > 100) {
    return NextResponse.json({ error: "A calendar, week, and timezone are required." }, { status: 400 });
  }

  let range: ReturnType<typeof getWeekRange>;
  try {
    range = getWeekRange(weekStart, timeZone);
  } catch {
    return NextResponse.json({ error: "The requested week or timezone is invalid." }, { status: 400 });
  }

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
    const events = await fetchCalendarEvents({
      accessToken: access.accessToken,
      calendarId,
      timeMin: range.timeMin,
      timeMax: range.timeMax,
      timeZone,
    });
    return NextResponse.json({ events, weekStart, timeZone }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const reconnect = error instanceof CalendarEventsError && error.needsReconnect;
    return NextResponse.json(
      {
        error: reconnect ? "Google authorization has expired. Reconnect Google Calendar." : "Could not fetch calendar events.",
        code: reconnect ? "google_reconnect_required" : "google_calendar_unavailable",
      },
      { status: reconnect ? 401 : 502 },
    );
  }
}
