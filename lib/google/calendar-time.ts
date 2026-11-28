export type CalendarEvent = {
  id: string;
  summary?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  status?: string;
};

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "UTC",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dateStringInTimeZone(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function parseDate(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error("Week start must be an ISO calendar date.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const value = new Date(Date.UTC(year, month - 1, day));
  if (
    value.getUTCFullYear() !== year ||
    value.getUTCMonth() !== month - 1 ||
    value.getUTCDate() !== day
  ) {
    throw new Error("Week start is not a valid calendar date.");
  }
  return value;
}

function formatDate(value: Date) {
  return dateFormatter.format(value);
}

export function shiftCalendarDate(date: string, days: number): string {
  const value = parseDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return formatDate(value);
}

export function getMondayDate(date: string): string {
  const value = parseDate(date);
  const daysSinceMonday = (value.getUTCDay() + 6) % 7;
  value.setUTCDate(value.getUTCDate() - daysSinceMonday);
  return formatDate(value);
}

export function getWeekDates(weekStart: string): string[] {
  parseDate(weekStart);
  return Array.from({ length: 7 }, (_, index) => shiftCalendarDate(weekStart, index));
}

function localParts(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  return Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
}

function zonedMidnightUtc(date: string, timeZone: string): Date {
  const target = parseDate(date);
  let candidate = target.getTime();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = localParts(new Date(candidate), timeZone);
    const represented = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const adjustment = target.getTime() - represented;
    candidate += adjustment;
    if (adjustment === 0) return new Date(candidate);
  }

  // Midnight can be skipped by a timezone transition. In that uncommon case,
  // use the first representable instant on that local calendar date.
  const center = target.getTime();
  for (let minute = -36 * 60; minute <= 36 * 60; minute += 1) {
    const instant = new Date(center + minute * 60_000);
    if (dateStringInTimeZone(instant, timeZone) === date) return instant;
  }
  throw new Error(`The date ${date} does not exist in ${timeZone}.`);
}

export function getWeekRange(weekStart: string, timeZone: string) {
  const monday = getMondayDate(weekStart);
  const nextMonday = shiftCalendarDate(monday, 7);
  return {
    timeMin: zonedMidnightUtc(monday, timeZone).toISOString(),
    timeMax: zonedMidnightUtc(nextMonday, timeZone).toISOString(),
    dates: getWeekDates(monday),
  };
}

export function formatEventTime(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(instant));
}

export function formatDayHeading(date: string, timeZone: string): string {
  const start = zonedMidnightUtc(date, timeZone);
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(start);
}

export type DayEvent = {
  id: string;
  title: string;
  time: string;
  allDay: boolean;
};

export function eventsByDay(
  events: CalendarEvent[],
  weekStart: string,
  timeZone: string,
): Map<string, DayEvent[]> {
  const dates = getWeekDates(weekStart);
  const buckets = new Map(dates.map((date) => [date, [] as DayEvent[]]));

  for (const event of events) {
    if (event.status === "cancelled") continue;
    if (!event.start || !event.end) continue;
    const allDay = Boolean(event.start.date && event.end.date);
    const startInstant = event.start.dateTime ? new Date(event.start.dateTime) : null;
    const endInstant = event.end.dateTime ? new Date(event.end.dateTime) : null;
    const startDate = event.start.date ?? (startInstant ? dateStringInTimeZone(startInstant, timeZone) : null);
    const endDate = event.end.date
      ? shiftCalendarDate(event.end.date, -1)
      : endInstant
        ? dateStringInTimeZone(new Date(endInstant.getTime() - 1), timeZone)
        : null;
    if (!startDate || !endDate) continue;

    for (const date of dates) {
      if (date < startDate || date > endDate) continue;
      let time = "All day";
      if (!allDay) {
        const startsHere = date === startDate;
        const endsHere = date === endDate;
        const startLabel = startsHere && startInstant
          ? formatEventTime(startInstant.toISOString(), timeZone)
          : "Continues";
        const endLabel = endsHere && endInstant
          ? formatEventTime(endInstant.toISOString(), timeZone)
          : "Continues";
        time = `${startLabel} – ${endLabel}`;
      }
      buckets.get(date)?.push({
        id: event.id,
        title: event.summary?.trim() || "Untitled event",
        time,
        allDay,
      });
    }
  }

  return buckets;
}
