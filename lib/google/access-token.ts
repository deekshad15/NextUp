type GoogleTokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
};

export class GoogleAuthorizationError extends Error {
  readonly needsReconnect = true;

  constructor() {
    super("Google authorization needs to be renewed.");
    this.name = "GoogleAuthorizationError";
  }
}

export async function getGoogleAccessToken(refreshToken: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth is not configured on the server.");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });

  const data = (await response.json()) as GoogleTokenResponse;
  if (!response.ok || !data.access_token) {
    if (data.error === "invalid_grant") throw new GoogleAuthorizationError();
    throw new Error("Google access token refresh failed.");
  }

  return data.access_token;
}
