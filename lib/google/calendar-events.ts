export type GoogleCalendarEvent = {
  id: string;
  summary?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  status?: string;
};

export class CalendarEventsError extends Error {
  readonly needsReconnect: boolean;

  constructor(message: string, needsReconnect = false) {
    super(message);
    this.name = "CalendarEventsError";
    this.needsReconnect = needsReconnect;
  }
}

export async function fetchCalendarEvents({
  accessToken,
  calendarId,
  timeMin,
  timeMax,
  timeZone,
  fetcher = fetch,
}: {
  accessToken: string;
  calendarId: string;
  timeMin: string;
  timeMax: string;
  timeZone: string;
  fetcher?: typeof fetch;
}): Promise<GoogleCalendarEvent[]> {
  const events: GoogleCalendarEvent[] = [];
  const seenPageTokens = new Set<string>();
  let pageToken: string | undefined;

  do {
    const url = new URL(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    );
    url.searchParams.set("timeMin", timeMin);
    url.searchParams.set("timeMax", timeMax);
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("timeZone", timeZone);
    url.searchParams.set("maxResults", "2500");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetcher(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new CalendarEventsError(
        "Could not fetch Google Calendar events.",
        response.status === 401,
      );
    }

    const page = (await response.json()) as {
      items?: GoogleCalendarEvent[];
      nextPageToken?: string;
    };
    events.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
    if (pageToken && seenPageTokens.has(pageToken)) {
      throw new CalendarEventsError("Google Calendar returned an invalid page sequence.");
    }
    if (pageToken) seenPageTokens.add(pageToken);
  } while (pageToken);

  return events;
}
