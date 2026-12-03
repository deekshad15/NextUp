"use client";

import {
  dateStringInTimeZone,
  formatDayHeading,
  getMondayDate,
  getWeekDates,
  shiftCalendarDate,
} from "@/lib/google/calendar-time.ts";
import { useCallback, useEffect, useMemo, useState } from "react";

type NextUpTask = {
  id: string;
  title: string;
  type: string;
  due_date: string | null;
  due_time: string | null;
  timezone: string | null;
  course_name: string;
  status: string;
};

function formatSavedDate(date: string | null) {
  if (!date) return "Date to confirm";
  const value = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(value.getTime())
    ? date
    : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(value);
}

export default function NextUpCalendar() {
  const [tasks, setTasks] = useState<NextUpTask[]>([]);
  const [weekStart, setWeekStart] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAllTasks, setShowAllTasks] = useState(false);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/tasks", { cache: "no-store" });
      const body = (await response.json()) as { tasks?: NextUpTask[]; error?: string };
      if (!response.ok) throw new Error(body.error || "Could not load your NextUp calendar.");
      setTasks(body.tasks ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your NextUp calendar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    setWeekStart(getMondayDate(dateStringInTimeZone(new Date(), zone)));
    void loadTasks();
    const refresh = () => void loadTasks();
    window.addEventListener("nextup-tasks-updated", refresh);
    return () => window.removeEventListener("nextup-tasks-updated", refresh);
  }, [loadTasks]);

  const dates = weekStart ? getWeekDates(weekStart) : [];
  const tasksByDate = useMemo(() => {
    const grouped = new Map<string, NextUpTask[]>();
    for (const task of tasks) {
      if (!task.due_date) continue;
      grouped.set(task.due_date, [...(grouped.get(task.due_date) ?? []), task]);
    }
    return grouped;
  }, [tasks]);
  const undatedCount = tasks.filter((task) => !task.due_date).length;
  const weekLabel = dates.length
    ? new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(`${dates[0]}T12:00:00Z`))
    : "This week";

  return (
    <section className="mb-7 rounded-3xl border border-[#dfe7dd] bg-white p-4 shadow-[0_20px_60px_-45px_rgba(29,43,36,0.45)] sm:p-7">
      <div className="flex flex-col gap-4 border-b border-[#edf0ec] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#59846a]">Your NextUp calendar</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Coursework at a glance</h2>
            <span className="rounded-full bg-[#eef5ee] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#52715b]">Saved in NextUp</span>
          </div>
          <p className="mt-2 text-sm text-[#718077]">A private coursework calendar. Adding tasks here does not change Google Calendar.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setWeekStart((value) => value ? shiftCalendarDate(value, -7) : value)} disabled={!weekStart} aria-label="Previous week" className="min-h-10 rounded-xl border border-[#dce3dc] px-3 text-sm font-medium text-[#395744] hover:bg-[#f7f9f6] disabled:opacity-50">Previous</button>
          <button type="button" onClick={() => { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; setWeekStart(getMondayDate(dateStringInTimeZone(new Date(), zone))); }} disabled={!weekStart} className="min-h-10 rounded-xl border border-[#dce3dc] px-4 text-sm font-medium text-[#395744] hover:bg-[#f7f9f6] disabled:opacity-50">Today</button>
          <button type="button" onClick={() => setWeekStart((value) => value ? shiftCalendarDate(value, 7) : value)} disabled={!weekStart} aria-label="Next week" className="min-h-10 rounded-xl border border-[#dce3dc] px-3 text-sm font-medium text-[#395744] hover:bg-[#f7f9f6] disabled:opacity-50">Next</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 py-4">
        <h3 className="text-lg font-semibold">{weekLabel}</h3>
        <p className="text-sm text-[#819187]">{tasks.length} saved {tasks.length === 1 ? "task" : "tasks"}{undatedCount ? ` · ${undatedCount} without a confirmed date` : ""}</p>
      </div>

      {error ? <p role="alert" className="mb-4 rounded-xl border border-[#e8c7c1] bg-[#fff7f5] px-4 py-3 text-sm text-[#873b31]">{error}</p> : null}
      {loading ? <p role="status" className="rounded-2xl bg-[#f7f9f6] px-5 py-10 text-center text-sm text-[#718077]">Loading your NextUp coursework…</p> : null}
      {!loading && !error ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {dates.map((date) => {
            const dateTasks = tasksByDate.get(date) ?? [];
            return (
              <section key={date} aria-label={formatDayHeading(date, "UTC")} className="min-h-36 rounded-2xl border border-[#e9eee8] bg-white p-3">
                <h4 className="mb-3 text-sm font-semibold text-[#395744]">{formatDayHeading(date, Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC")}</h4>
                {dateTasks.length ? (
                  <ul className="space-y-2">
                    {dateTasks.map((task) => (
                      <li key={task.id} className="rounded-xl bg-[#edf4ed] px-3 py-2.5">
                        <p className="break-words text-sm font-medium leading-5 text-[#263b2d]">{task.title}</p>
                        <p className="mt-1 truncate text-[11px] leading-4 text-[#60766a]">{task.course_name}{task.due_time ? ` · ${task.due_time}${task.timezone ? ` ${task.timezone}` : ""}` : ""}</p>
                        {task.status === "suggested" ? <span className="mt-1 inline-block text-[10px] font-semibold uppercase tracking-wide text-[#8b672e]">Suggested</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-[#9aa69f]">No coursework</p>}
              </section>
            );
          })}
        </div>
      ) : null}

      {!loading && !error && tasks.length ? (
        <div className="mt-6 border-t border-[#edf0ec] pt-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#294b38]">All saved coursework</h3>
              <p className="mt-1 text-xs text-[#819187]">Every task from every syllabus, including dates outside this week.</p>
            </div>
            <span className="text-xs font-medium text-[#819187]">{tasks.length} total</span>
          </div>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {(showAllTasks ? tasks : tasks.slice(0, 6)).map((task) => (
              <li key={`all-${task.id}`} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#e9eee8] bg-[#fbfcfa] px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#304a38]">{task.title}</p>
                  <p className="mt-1 truncate text-xs text-[#718077]">{task.course_name} · {formatSavedDate(task.due_date)}{task.due_time ? ` · ${task.due_time}` : ""}</p>
                </div>
                {task.due_date ? (
                  <button type="button" onClick={() => setWeekStart(getMondayDate(task.due_date!))} className="shrink-0 rounded-lg border border-[#dce3dc] px-2.5 py-1.5 text-[11px] font-semibold text-[#52715b] hover:bg-white">View week</button>
                ) : <span className="shrink-0 rounded-full bg-[#fff3e2] px-2.5 py-1 text-[10px] font-semibold text-[#946221]">Needs date</span>}
              </li>
            ))}
          </ul>
          {tasks.length > 6 ? (
            <button type="button" onClick={() => setShowAllTasks((value) => !value)} className="mt-3 text-xs font-semibold text-[#52715b] underline decoration-[#bfd0c1] underline-offset-4">
              {showAllTasks ? "Show fewer" : `Show all ${tasks.length} tasks`}
            </button>
          ) : null}
        </div>
      ) : null}

      {!loading && !error && !tasks.length ? (
        <p className="mt-3 rounded-xl bg-[#f7f9f6] px-4 py-3 text-center text-sm text-[#7b897f]">Save coursework from a syllabus preview to start filling your calendar.</p>
      ) : null}
    </section>
  );
}
