import { NextResponse, type NextRequest } from "next/server";
import { saveGoogleRefreshToken } from "@/lib/google/save-refresh-token";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const destination = new URL("/dashboard", request.url);
  if (!code) {
    destination.pathname = "/";
    destination.searchParams.set("auth", "error");
    return NextResponse.redirect(destination);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    destination.pathname = "/";
    destination.searchParams.set("auth", "error");
    return NextResponse.redirect(destination);
  }

  const refreshToken = data.session?.provider_refresh_token;
  if (refreshToken) {
    const profileSave = await saveGoogleRefreshToken(
      createAdminClient(),
      data.user.id,
      refreshToken,
    );
    if (!profileSave.ok) {
      console.error("Supabase profile upsert failed", {
        code: profileSave.code,
      });
      destination.searchParams.set("calendarAuth", "profile-error");
      return NextResponse.redirect(destination);
    }
  } else {
    destination.searchParams.set("calendarAuth", "missing-refresh-token");
  }

  return NextResponse.redirect(destination);
}
