"use client";

import { signInWithGoogle } from "@/app/actions";
import {
  dateStringInTimeZone,
  eventsByDay,
  formatDayHeading,
  getMondayDate,
  getWeekDates,
  shiftCalendarDate,
  type CalendarEvent,
  type DayEvent,
} from "@/lib/google/calendar-time.ts";
import { useEffect, useMemo, useState } from "react";

type Calendar = {
  id: string;
  summary: string;
  primary?: boolean;
  timeZone?: string;
};

type ApiError = { error?: string; code?: string };

async function readError(response: Response): Promise<ApiError> {
  try {
    return (await response.json()) as ApiError;
  } catch {
    return {};
  }
}

export default function CalendarDashboard({ authNotice }: { authNotice?: string }) {
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [calendarId, setCalendarId] = useState("");
  const [timeZone, setTimeZone] = useState("");
  const [weekStart, setWeekStart] = useState("");
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [error, setError] = useState("");
  const [needsReconnect, setNeedsReconnect] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCalendars() {
      setCalendarLoading(true);
      setError("");
      try {
        const response = await fetch("/api/calendars", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) {
          const body = await readError(response);
          setNeedsReconnect(body.code === "google_reconnect_required" || response.status === 409);
          throw new Error(body.error || "Could not load your Google calendars.");
        }
        const body = (await response.json()) as { items?: Calendar[] };
        const items = body.items ?? [];
        setCalendars(items);
        const preferred = items.find((item) => item.primary) ?? items[0];
        if (!preferred) {
          setError("No Google calendars are available for this account.");
          return;
        }
        const zone = preferred.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        setCalendarId(preferred.id);
        setTimeZone(zone);
        setWeekStart(getMondayDate(dateStringInTimeZone(new Date(), zone)));
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Could not load your Google calendars.");
      } finally {
        if (!controller.signal.aborted) setCalendarLoading(false);
      }
    }
    void loadCalendars();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!calendarId || !weekStart || !timeZone) return;
    const controller = new AbortController();
    async function loadEvents() {
      setEventsLoading(true);
      setError("");
      setNeedsReconnect(false);
      setEvents([]);
      try {
        const response = await fetch(
          `/api/calendars/${encodeURIComponent(calendarId)}/events?weekStart=${encodeURIComponent(weekStart)}&timeZone=${encodeURIComponent(timeZone)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) {
          const body = await readError(response);
          setNeedsReconnect(body.code === "google_reconnect_required" || response.status === 409);
          throw new Error(body.error || "Could not load events for this week.");
        }
        const body = (await response.json()) as { events?: CalendarEvent[] };
        setEvents(body.events ?? []);
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Could not load events for this week.");
      } finally {
        if (!controller.signal.aborted) setEventsLoading(false);
      }
    }
    void loadEvents();
    return () => controller.abort();
  }, [calendarId, weekStart, timeZone]);

  const days = useMemo(
    () => weekStart && timeZone ? eventsByDay(events, weekStart, timeZone) : new Map<string, DayEvent[]>(),
    [events, weekStart, timeZone],
  );
  const dates = weekStart ? getWeekDates(weekStart) : [];
  const selectedCalendar = calendars.find((calendar) => calendar.id === calendarId);
  const today = timeZone ? dateStringInTimeZone(new Date(), timeZone) : "";
  const formattedWeek = dates.length
    ? new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(`${dates[0]}T12:00:00Z`))
    : "This week";

  function selectCalendar(nextId: string) {
    const calendar = calendars.find((item) => item.id === nextId);
    if (!calendar) return;
    const zone = calendar.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    setCalendarId(nextId);
    setTimeZone(zone);
    setWeekStart(getMondayDate(dateStringInTimeZone(new Date(), zone)));
  }

  const showReconnect = needsReconnect || Boolean(authNotice);

  return (
    <section className="rounded-3xl border border-[#e8e2ef] bg-white p-4 shadow-[0_20px_60px_-45px_rgba(29,43,36,0.45)] sm:p-7">
      <div className="flex flex-col gap-5 border-b border-[#f0edf4] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6847c7]">Your calendar</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Week at a glance</h1>
          <p className="mt-2 text-sm text-[#81798f]">Showing times in {timeZone || "your calendar timezone"}.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          {calendars.length > 0 ? (
            <label className="flex items-center gap-2 text-sm text-[#706583]">
              <span className="sr-only">Google calendar</span>
              <select
                value={calendarId}
                onChange={(event) => selectCalendar(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#e2dced] bg-white px-3 text-sm text-[#252033] sm:w-60"
                aria-label="Choose a Google calendar"
              >
                {calendars.map((calendar) => (
                  <option key={calendar.id} value={calendar.id}>
                    {calendar.summary}{calendar.primary ? " (Primary)" : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWeekStart((value) => value ? shiftCalendarDate(value, -7) : value)}
              disabled={!weekStart}
              aria-label="Previous week"
              className="min-h-11 rounded-xl border border-[#e2dced] px-3 text-sm font-medium text-[#4b19c8] hover:bg-[#f7f5fa] disabled:opacity-50"
            >Previous</button>
            <button
              type="button"
              onClick={() => timeZone && setWeekStart(getMondayDate(dateStringInTimeZone(new Date(), timeZone)))}
              disabled={!timeZone}
              className="min-h-11 rounded-xl border border-[#e2dced] px-4 text-sm font-medium text-[#4b19c8] hover:bg-[#f7f5fa] disabled:opacity-50"
            >Today</button>
            <button
              type="button"
              onClick={() => setWeekStart((value) => value ? shiftCalendarDate(value, 7) : value)}
              disabled={!weekStart}
              aria-label="Next week"
              className="min-h-11 rounded-xl border border-[#e2dced] px-3 text-sm font-medium text-[#4b19c8] hover:bg-[#f7f5fa] disabled:opacity-50"
            >Next</button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 py-4">
        <h2 className="text-lg font-semibold">{formattedWeek}</h2>
        {selectedCalendar ? <p className="text-sm text-[#8f879b]">{selectedCalendar.summary}</p> : null}
      </div>

      {authNotice ? <p role="alert" className="mb-4 rounded-xl border border-[#e8c7c1] bg-[#fff7f5] px-4 py-3 text-sm text-[#873b31]">{authNotice}</p> : null}
      {error ? (
        <div role="alert" className="mb-4 rounded-xl border border-[#e8c7c1] bg-[#fff7f5] px-4 py-3 text-sm text-[#873b31]">
          <p>{error}</p>
          {showReconnect ? (
            <form action={signInWithGoogle} className="mt-3">
              <button className="rounded-full bg-[#4b19c8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#36129b]">Reconnect Google Calendar</button>
            </form>
          ) : null}
        </div>
      ) : null}

      {calendarLoading ? (
        <p role="status" className="rounded-2xl bg-[#f7f5fa] px-5 py-10 text-center text-sm text-[#81798f]">Loading your Google calendars…</p>
      ) : null}
      {!calendarLoading && !error && eventsLoading ? (
        <p role="status" className="rounded-2xl bg-[#f7f5fa] px-5 py-10 text-center text-sm text-[#81798f]">Loading events for this week…</p>
      ) : null}
      {!calendarLoading && !eventsLoading && !error && !dates.length ? (
        <p role="status" className="rounded-2xl bg-[#f7f5fa] px-5 py-10 text-center text-sm text-[#81798f]">Choose a calendar to see your week.</p>
      ) : null}
      {!calendarLoading && !eventsLoading && !error && dates.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {dates.map((date) => {
            const dayEvents = days.get(date) ?? [];
            return (
              <section key={date} aria-label={formatDayHeading(date, timeZone)} className={`min-h-40 rounded-2xl border p-3 ${date === today ? "border-[#9b85e5] bg-[#f6f3fc]" : "border-[#eeeaf3] bg-white"}`}>
                <h3 className="mb-3 flex items-center justify-between text-sm font-semibold text-[#4b19c8]">
                  <span>{formatDayHeading(date, timeZone)}</span>
                  {date === today ? <span className="rounded-full bg-[#ece6f8] px-2 py-0.5 text-[10px] uppercase tracking-wide">Today</span> : null}
                </h3>
                {dayEvents.length ? (
                  <ul className="space-y-2">
                    {dayEvents.map((event, index) => (
                      <li key={`${event.id}-${date}-${index}`} className="rounded-xl bg-[#f1edfa] px-3 py-2.5">
                        <p className="break-words text-sm font-medium leading-5 text-[#302441]">{event.title}</p>
                        <p className="mt-1 text-xs leading-4 text-[#756987]">{event.time}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-[#a59dab]">No events</p>}
              </section>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
