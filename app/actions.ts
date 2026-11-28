"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GOOGLE_OAUTH_SCOPE_PARAMETER } from "@/lib/google/scopes";
import { createClient } from "@/lib/supabase/server";

async function getSiteOrigin() {
  const requestHeaders = await headers();
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (configuredUrl) return configuredUrl;

  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  if (!host) throw new Error("Could not determine the site URL.");
  return `${protocol}://${host}`;
}

export async function signInWithGoogle() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${await getSiteOrigin()}/auth/callback`,
      scopes: GOOGLE_OAUTH_SCOPE_PARAMETER,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error || !data.url) redirect("/?auth=error");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
