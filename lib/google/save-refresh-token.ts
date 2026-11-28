type ProfileAdminClient = {
  from: (table: "profiles") => {
    upsert: (
      values: { id: string; google_refresh_token: string },
      options: { onConflict: "id" },
    ) => PromiseLike<{ error: { code?: string } | null }>;
  };
};

export async function saveGoogleRefreshToken(
  adminClient: ProfileAdminClient,
  userId: string,
  refreshToken: string,
): Promise<{ ok: true } | { ok: false; code: string }> {
  const { error } = await adminClient.from("profiles").upsert(
    { id: userId, google_refresh_token: refreshToken },
    { onConflict: "id" },
  );

  return error ? { ok: false, code: error.code ?? "unknown" } : { ok: true };
}
