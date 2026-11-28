import { NextResponse } from "next/server";
import { getGoogleAccessToken } from "@/lib/google/access-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await createAdminClient()
    .from("profiles")
    .select("google_refresh_token")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json({ error: "Could not load calendar credentials." }, { status: 500 });
  }
  if (!profile?.google_refresh_token) {
    return NextResponse.json({ error: "Google Calendar access is not connected." }, { status: 409 });
  }

  try {
    const accessToken = await getGoogleAccessToken(profile.google_refresh_token);
    const response = await fetch("https://www.googleapis.com/calendar/v3/users/me/calendarList", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json({ error: "Could not fetch Google calendars." }, { status: 502 });
    }

    const data = await response.json();
    return NextResponse.json({ items: data.items ?? [] });
  } catch {
    return NextResponse.json({ error: "Could not access Google calendars." }, { status: 502 });
  }
}
