import { NextResponse, type NextRequest } from "next/server";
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
    const { error: profileError } = await createAdminClient().from("profiles").upsert(
      { id: data.user.id, google_refresh_token: refreshToken },
      { onConflict: "id" },
    );

    if (profileError) {
      console.error("Supabase profile upsert failed", {
        code: profileError.code,
        message: profileError.message,
      });
      destination.searchParams.set("calendarAuth", "profile-error");
      return NextResponse.redirect(destination);
    }
  } else {
    destination.searchParams.set("calendarAuth", "missing-refresh-token");
  }

  return NextResponse.redirect(destination);
}
