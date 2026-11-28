export type GoogleCalendar = {
  id: string;
  summary?: string;
  primary?: boolean;
  timeZone?: string;
};

export class CalendarListError extends Error {
  readonly needsReconnect: boolean;

  constructor(needsReconnect = false) {
    super("Could not fetch Google calendars.");
    this.name = "CalendarListError";
    this.needsReconnect = needsReconnect;
  }
}

export async function fetchGoogleCalendars(
  accessToken: string,
  fetcher: typeof fetch = fetch,
): Promise<GoogleCalendar[]> {
  const response = await fetcher("https://www.googleapis.com/calendar/v3/users/me/calendarList", {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) throw new CalendarListError(response.status === 401);

  const result = (await response.json()) as { items?: GoogleCalendar[] };
  return result.items ?? [];
}
