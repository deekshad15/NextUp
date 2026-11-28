import assert from "node:assert/strict";
import test from "node:test";
import { fetchGoogleCalendars, CalendarListError } from "../lib/google/calendar-list.ts";
import { fetchCalendarEvents, CalendarEventsError } from "../lib/google/calendar-events.ts";
import { getUserGoogleAccessToken } from "../lib/google/calendar-server.ts";
import { eventsByDay, getWeekRange } from "../lib/google/calendar-time.ts";
import { GOOGLE_OAUTH_SCOPES, GOOGLE_OAUTH_SCOPE_PARAMETER } from "../lib/google/scopes.ts";
import { saveGoogleRefreshToken } from "../lib/google/save-refresh-token.ts";

test("requests only Google identity and read-only Calendar scopes", () => {
  assert.deepEqual(GOOGLE_OAUTH_SCOPES, [
    "openid",
    "email",
    "profile",
    "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    "https://www.googleapis.com/auth/calendar.events.readonly",
  ]);
  assert.equal(GOOGLE_OAUTH_SCOPE_PARAMETER, GOOGLE_OAUTH_SCOPES.join(" "));
  const calendarScopes = GOOGLE_OAUTH_SCOPES.filter((scope) => scope.includes("/auth/calendar."));
  assert.ok(calendarScopes.every((scope) => scope.endsWith(".readonly")));
});

test("calendar listing uses a read-only GET request and reconnects after revoked access", async () => {
  let requestMethod = "";
  const items = await fetchGoogleCalendars("access-token", async (_input, init) => {
    requestMethod = init?.method ?? "";
    return Response.json({ items: [{ id: "primary", primary: true }] });
  });
  assert.equal(requestMethod, "GET");
  assert.deepEqual(items, [{ id: "primary", primary: true }]);

  await assert.rejects(
    fetchGoogleCalendars("access-token", async () => new Response(null, { status: 401 })),
    (error: unknown) => error instanceof CalendarListError && error.needsReconnect,
  );
});

test("replacing a saved Google refresh token uses an upsert and does not return the token", async () => {
  let storedToken = "previous-token";
  let conflictTarget = "";
  const adminClient = {
    from: () => ({
      upsert: async (values: { id: string; google_refresh_token: string }, options: { onConflict: string }) => {
        conflictTarget = options.onConflict;
        storedToken = values.google_refresh_token;
        return { error: null };
      },
    }),
  };

  const result = await saveGoogleRefreshToken(adminClient, "user-a", "replacement-token");
  assert.equal(storedToken, "replacement-token");
  assert.equal(conflictTarget, "id");
  assert.deepEqual(result, { ok: true });
  assert.equal(JSON.stringify(result).includes("replacement-token"), false);
});

test("rejects unauthenticated requests before loading any Google credential", async () => {
  let profileReads = 0;
  let refreshes = 0;
  const result = await getUserGoogleAccessToken({
    authClient: { auth: { getUser: async () => ({ data: { user: null }, error: new Error("no session") }) } },
    loadRefreshToken: async () => { profileReads += 1; return { refreshToken: "unexpected" }; },
    refreshAccessToken: async () => { refreshes += 1; return "unexpected"; },
  });
  assert.deepEqual(result, {
    ok: false,
    status: 401,
    code: "authentication_required",
    message: "Authentication required.",
  });
  assert.equal(profileReads, 0);
  assert.equal(refreshes, 0);
});

test("loads credentials only for the authenticated Supabase identity", async () => {
  const requestedUserIds: string[] = [];
  const result = await getUserGoogleAccessToken({
    authClient: { auth: { getUser: async () => ({ data: { user: { id: "user-a" } } }) } },
    loadRefreshToken: async (userId) => {
      requestedUserIds.push(userId);
      return { refreshToken: "server-only-refresh-token" };
    },
    refreshAccessToken: async (refreshToken) => {
      assert.equal(refreshToken, "server-only-refresh-token");
      return "server-only-access-token";
    },
  });
  assert.deepEqual(requestedUserIds, ["user-a"]);
  assert.deepEqual(result, { ok: true, userId: "user-a", accessToken: "server-only-access-token" });
});

test("requires reconnect when no saved refresh token or Google authorization remains", async () => {
  const noToken = await getUserGoogleAccessToken({
    authClient: { auth: { getUser: async () => ({ data: { user: { id: "user-a" } } }) } },
    loadRefreshToken: async () => ({ refreshToken: null }),
    refreshAccessToken: async () => "unused",
  });
  assert.equal(noToken.ok, false);
  if (!noToken.ok) assert.equal(noToken.code, "google_reconnect_required");

  const expired = await getUserGoogleAccessToken({
    authClient: { auth: { getUser: async () => ({ data: { user: { id: "user-a" } } }) } },
    loadRefreshToken: async () => ({ refreshToken: "saved" }),
    refreshAccessToken: async () => { throw Object.assign(new Error("expired"), { needsReconnect: true }); },
  });
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.code, "google_reconnect_required");
});

test("uses timezone-aware exclusive week boundaries across daylight saving time", () => {
  const range = getWeekRange("2026-03-08", "America/Los_Angeles");
  assert.deepEqual(range.dates, [
    "2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05",
    "2026-03-06", "2026-03-07", "2026-03-08",
  ]);
  assert.equal(range.timeMin, "2026-03-02T08:00:00.000Z");
  assert.equal(range.timeMax, "2026-03-09T07:00:00.000Z");
});

test("requests expanded recurring instances with GET, paginates, and passes the selected date range", async () => {
  const requests: { url: URL; method?: string }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    requests.push({ url, method: init?.method });
    if (requests.length === 1) {
      return Response.json({ items: [{ id: "instance-1" }], nextPageToken: "page-2" });
    }
    return Response.json({ items: [{ id: "instance-2" }] });
  };
  const events = await fetchCalendarEvents({
    accessToken: "access-token",
    calendarId: "student@example.com",
    timeMin: "2026-03-02T08:00:00.000Z",
    timeMax: "2026-03-09T07:00:00.000Z",
    timeZone: "America/Los_Angeles",
    fetcher,
  });
  assert.deepEqual(events.map((event) => event.id), ["instance-1", "instance-2"]);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url.searchParams.get("singleEvents"), "true");
  assert.equal(requests[0].url.searchParams.get("orderBy"), "startTime");
  assert.equal(requests[0].url.searchParams.get("timeMin"), "2026-03-02T08:00:00.000Z");
  assert.equal(requests[0].url.searchParams.get("timeMax"), "2026-03-09T07:00:00.000Z");
  assert.equal(requests[1].url.searchParams.get("pageToken"), "page-2");
  assert.match(requests[0].url.pathname, /student%40example\.com/);
  assert.deepEqual(requests.map((request) => request.method), ["GET", "GET"]);
});

test("surfaces Google event request errors without response bodies or credentials", async () => {
  const fetcher: typeof fetch = async () => new Response("sensitive provider response", { status: 401 });
  await assert.rejects(
    fetchCalendarEvents({
      accessToken: "secret-access-token",
      calendarId: "primary",
      timeMin: "2026-03-02T08:00:00.000Z",
      timeMax: "2026-03-09T07:00:00.000Z",
      timeZone: "UTC",
      fetcher,
    }),
    (error: unknown) => error instanceof CalendarEventsError && error.needsReconnect && !error.message.includes("secret"),
  );
});

test("splits spanning events by local day and treats all-day end as exclusive", () => {
  const days = eventsByDay([
    {
      id: "multi-day",
      summary: "Conference",
      start: { dateTime: "2026-03-06T23:30:00-08:00" },
      end: { dateTime: "2026-03-08T00:00:00-07:00" },
    },
    {
      id: "all-day",
      summary: "Break",
      start: { date: "2026-03-07" },
      end: { date: "2026-03-09" },
    },
  ], "2026-03-02", "America/Los_Angeles");
  assert.equal(days.get("2026-03-06")?.[0].time, "11:30 PM – Continues");
  assert.equal(days.get("2026-03-07")?.some((event) => event.id === "multi-day"), true);
  assert.equal(days.get("2026-03-08")?.some((event) => event.id === "multi-day"), false);
  assert.equal(days.get("2026-03-07")?.find((event) => event.id === "all-day")?.time, "All day");
  assert.equal(days.get("2026-03-08")?.some((event) => event.id === "all-day"), true);
  const nextWeek = eventsByDay([
    { id: "all-day", start: { date: "2026-03-07" }, end: { date: "2026-03-09" } },
  ], "2026-03-09", "America/Los_Angeles");
  assert.equal(nextWeek.get("2026-03-09")?.some((event) => event.id === "all-day"), false);
});
