export type AuthenticatedGoogleAccess =
  | { ok: true; userId: string; accessToken: string }
  | {
      ok: false;
      status: 401 | 409 | 500 | 502;
      code: string;
      message: string;
    };

type GoogleAuthDependencies = {
  authClient: {
    auth: {
      getUser: () => Promise<{
        data: { user: { id: string } | null };
        error?: unknown;
      }>;
    };
  };
  loadRefreshToken: (userId: string) => Promise<{
    refreshToken: string | null;
    error?: unknown;
  }>;
  refreshAccessToken: (refreshToken: string) => Promise<string>;
};

export async function getUserGoogleAccessToken({
  authClient,
  loadRefreshToken,
  refreshAccessToken,
}: GoogleAuthDependencies): Promise<AuthenticatedGoogleAccess> {
  const { data, error } = await authClient.auth.getUser();
  if (error || !data.user) {
    return {
      ok: false,
      status: 401,
      code: "authentication_required",
      message: "Authentication required.",
    };
  }

  const userId = data.user.id;
  const profile = await loadRefreshToken(userId);
  if (profile.error) {
    return {
      ok: false,
      status: 500,
      code: "calendar_credentials_unavailable",
      message: "Could not load calendar credentials.",
    };
  }
  if (!profile.refreshToken) {
    return {
      ok: false,
      status: 409,
      code: "google_reconnect_required",
      message: "Google Calendar access is not connected.",
    };
  }

  try {
    return {
      ok: true,
      userId,
      accessToken: await refreshAccessToken(profile.refreshToken),
    };
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "needsReconnect" in error &&
      error.needsReconnect === true
    ) {
      return {
        ok: false,
        status: 401,
        code: "google_reconnect_required",
        message: "Google authorization has expired. Reconnect Google Calendar.",
      };
    }

    return {
      ok: false,
      status: 502,
      code: "google_calendar_unavailable",
      message: "Could not access Google Calendar.",
    };
  }
}
