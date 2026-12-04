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
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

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

  async function deleteTask(task: NextUpTask) {
    if (!window.confirm(`Delete “${task.title}” from your NextUp calendar?`)) return;
    setDeletingTaskId(task.id);
    setActionError("");
    try {
      const response = await fetch(`/api/tasks/${encodeURIComponent(task.id)}`, { method: "DELETE" });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not delete this task.");
      setTasks((current) => current.filter((item) => item.id !== task.id));
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not delete this task.");
    } finally {
      setDeletingTaskId(null);
    }
  }

  async function resetCalendar() {
    setResetting(true);
    setActionError("");
    try {
      const response = await fetch("/api/tasks", { method: "DELETE" });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not reset your NextUp calendar.");
      setTasks([]);
      setShowAllTasks(false);
      setConfirmReset(false);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not reset your NextUp calendar.");
    } finally {
      setResetting(false);
    }
  }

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
    <section className="mb-7 rounded-3xl border border-[#e6e0ef] bg-white p-4 shadow-[0_20px_60px_-45px_rgba(29,43,36,0.45)] sm:p-7">
      <div className="flex flex-col gap-4 border-b border-[#f0edf4] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6847c7]">Your NextUp calendar</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Coursework at a glance</h2>
            <span className="rounded-full bg-[#f1edfb] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#5b39b8]">Saved in NextUp</span>
          </div>
          <p className="mt-2 text-sm text-[#81798f]">A private coursework calendar. Adding tasks here does not change Google Calendar.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setWeekStart((value) => value ? shiftCalendarDate(value, -7) : value)} disabled={!weekStart} aria-label="Previous week" className="min-h-10 rounded-xl border border-[#e2dced] px-3 text-sm font-medium text-[#4b19c8] hover:bg-[#f7f5fa] disabled:opacity-50">Previous</button>
          <button type="button" onClick={() => { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; setWeekStart(getMondayDate(dateStringInTimeZone(new Date(), zone))); }} disabled={!weekStart} className="min-h-10 rounded-xl border border-[#e2dced] px-4 text-sm font-medium text-[#4b19c8] hover:bg-[#f7f5fa] disabled:opacity-50">Today</button>
          <button type="button" onClick={() => setWeekStart((value) => value ? shiftCalendarDate(value, 7) : value)} disabled={!weekStart} aria-label="Next week" className="min-h-10 rounded-xl border border-[#e2dced] px-3 text-sm font-medium text-[#4b19c8] hover:bg-[#f7f5fa] disabled:opacity-50">Next</button>
          {tasks.length ? <button type="button" onClick={() => setConfirmReset(true)} disabled={resetting || Boolean(deletingTaskId)} className="min-h-10 rounded-xl border border-[#e8c7c1] px-3 text-sm font-semibold text-[#873b31] hover:bg-[#fff7f5] disabled:opacity-50">Reset calendar</button> : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 py-4">
        <h3 className="text-lg font-semibold">{weekLabel}</h3>
        <p className="text-sm text-[#8f879b]">{tasks.length} saved {tasks.length === 1 ? "task" : "tasks"}{undatedCount ? ` · ${undatedCount} without a confirmed date` : ""}</p>
      </div>

      {error ? <p role="alert" className="mb-4 rounded-xl border border-[#e8c7c1] bg-[#fff7f5] px-4 py-3 text-sm text-[#873b31]">{error}</p> : null}
      {actionError ? <p role="alert" className="mb-4 rounded-xl border border-[#e8c7c1] bg-[#fff7f5] px-4 py-3 text-sm text-[#873b31]">{actionError}</p> : null}
      {confirmReset ? (
        <div role="group" aria-labelledby="reset-calendar-title" aria-describedby="reset-calendar-description" className="mb-4 flex flex-col gap-3 rounded-2xl border border-[#e8c7c1] bg-[#fff7f5] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 id="reset-calendar-title" className="text-sm font-semibold text-[#873b31]">Reset your NextUp calendar?</h3>
            <p id="reset-calendar-description" className="mt-1 text-xs leading-5 text-[#7b5a56]">This removes all saved courses and tasks from NextUp. It does not change Google Calendar and cannot be undone.</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => setConfirmReset(false)} disabled={resetting} className="min-h-10 rounded-lg border border-[#e8c7c1] px-3 text-xs font-semibold text-[#873b31] disabled:opacity-50">Cancel</button>
            <button type="button" onClick={resetCalendar} disabled={resetting} className="min-h-10 rounded-lg bg-[#873b31] px-3 text-xs font-semibold text-white disabled:opacity-60">{resetting ? "Resetting…" : "Reset calendar"}</button>
          </div>
        </div>
      ) : null}
      {loading ? <p role="status" className="rounded-2xl bg-[#f7f5fa] px-5 py-10 text-center text-sm text-[#81798f]">Loading your NextUp coursework…</p> : null}
      {!loading && !error ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {dates.map((date) => {
            const dateTasks = tasksByDate.get(date) ?? [];
            return (
              <section key={date} aria-label={formatDayHeading(date, "UTC")} className="min-h-36 rounded-2xl border border-[#eeeaf3] bg-white p-3">
                <h4 className="mb-3 text-sm font-semibold text-[#4b19c8]">{formatDayHeading(date, Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC")}</h4>
                {dateTasks.length ? (
                  <ul className="space-y-2">
                    {dateTasks.map((task) => (
                      <li key={task.id} className="rounded-xl bg-[#f1edfa] px-3 py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="break-words text-sm font-medium leading-5 text-[#302441]">{task.title}</p>
                          <button type="button" onClick={() => void deleteTask(task)} disabled={deletingTaskId === task.id || resetting} aria-label={`Delete ${task.title}`} className="shrink-0 text-[10px] font-semibold text-[#873b31] underline decoration-[#e8c7c1] underline-offset-2 disabled:opacity-50">{deletingTaskId === task.id ? "Deleting…" : "Delete"}</button>
                        </div>
                        <p className="mt-1 truncate text-[11px] leading-4 text-[#756987]">{task.course_name}{task.due_time ? ` · ${task.due_time}${task.timezone ? ` ${task.timezone}` : ""}` : ""}</p>
                        {task.status === "suggested" ? <span className="mt-1 inline-block text-[10px] font-semibold uppercase tracking-wide text-[#8b672e]">Suggested</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-[#a59dab]">No coursework</p>}
              </section>
            );
          })}
        </div>
      ) : null}

      {!loading && !error && tasks.length ? (
        <div className="mt-6 border-t border-[#f0edf4] pt-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#351b68]">All saved coursework</h3>
              <p className="mt-1 text-xs text-[#8f879b]">Every task from every syllabus, including dates outside this week.</p>
            </div>
            <span className="text-xs font-medium text-[#8f879b]">{tasks.length} total</span>
          </div>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {(showAllTasks ? tasks : tasks.slice(0, 6)).map((task) => (
              <li key={`all-${task.id}`} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#eeeaf3] bg-[#fcfbfe] px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#3c2c5d]">{task.title}</p>
                  <p className="mt-1 truncate text-xs text-[#81798f]">{task.course_name} · {formatSavedDate(task.due_date)}{task.due_time ? ` · ${task.due_time}` : ""}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {task.due_date ? (
                    <button type="button" onClick={() => setWeekStart(getMondayDate(task.due_date!))} className="rounded-lg border border-[#e2dced] px-2.5 py-1.5 text-[11px] font-semibold text-[#5b39b8] hover:bg-white">View week</button>
                  ) : <span className="rounded-full bg-[#fff3e2] px-2.5 py-1 text-[10px] font-semibold text-[#946221]">Needs date</span>}
                  <button type="button" onClick={() => void deleteTask(task)} disabled={deletingTaskId === task.id || resetting} aria-label={`Delete ${task.title}`} className="rounded-lg border border-[#e8c7c1] px-2.5 py-1.5 text-[11px] font-semibold text-[#873b31] hover:bg-[#fff7f5] disabled:opacity-50">{deletingTaskId === task.id ? "Deleting…" : "Delete"}</button>
                </div>
              </li>
            ))}
          </ul>
          {tasks.length > 6 ? (
            <button type="button" onClick={() => setShowAllTasks((value) => !value)} className="mt-3 text-xs font-semibold text-[#5b39b8] underline decoration-[#d1c5ec] underline-offset-4">
              {showAllTasks ? "Show fewer" : `Show all ${tasks.length} tasks`}
            </button>
          ) : null}
        </div>
      ) : null}

      {!loading && !error && !tasks.length ? (
        <p className="mt-3 rounded-xl bg-[#f7f5fa] px-4 py-3 text-center text-sm text-[#847c91]">Save coursework from a syllabus preview to start filling your calendar.</p>
      ) : null}
    </section>
  );
}
