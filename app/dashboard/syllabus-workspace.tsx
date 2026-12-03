"use client";

import { useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";

type CourseworkItem = {
  title: string;
  type: "exam" | "homework" | "quiz" | "project";
  event_kind: "submission" | "presentation" | "exam" | "quiz";
  due_date: string | null;
  due_time: string | null;
  timezone: string | null;
  grade_weight_percent: number | null;
  candidate_dates: string[];
  source_pages: number[];
  notes: string;
};

type ExtractionResult = {
  filename: string;
  items: CourseworkItem[];
  review_count: number;
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function needsReview(item: CourseworkItem) {
  return !item.due_date || !item.due_time || !item.timezone || item.candidate_dates.length > 0;
}

function formatDueDate(date: string | null) {
  if (!date) return "Date to confirm";
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function displayKind(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function SyllabusWorkspace({ canSave = false }: { canSave?: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [courseName, setCourseName] = useState("");
  const [expandedItems, setExpandedItems] = useState<Record<number, boolean>>({});
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);

  function chooseFile(nextFile?: File) {
    setError("");
    setSaveError("");
    setResult(null);
    setSavedCount(null);
    setExpandedItems({});
    if (!nextFile) return;
    if (!nextFile.name.toLowerCase().endsWith(".pdf")) {
      setFile(null);
      setError("Please choose a PDF syllabus.");
      return;
    }
    if (nextFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("This file is larger than 10 MB. Choose a smaller PDF.");
      return;
    }
    setFile(nextFile);
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    chooseFile(event.target.files?.[0]);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files?.[0]);
  }

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || loading) return;

    setLoading(true);
    setError("");
    setSaveError("");
    setResult(null);
    setSavedCount(null);
    setExpandedItems({});
    try {
      const formData = new FormData();
      formData.append("syllabus", file);
      const endpoint = process.env.NODE_ENV === "development"
        ? "http://127.0.0.1:5328/api/extract"
        : "/api/extract";
      const response = await fetch(endpoint, { method: "POST", body: formData });
      let body: Partial<ExtractionResult> & { error?: string };
      try {
        body = (await response.json()) as Partial<ExtractionResult> & { error?: string };
      } catch {
        throw new Error("The syllabus parser returned an unreadable response. Please try again.");
      }
      if (!response.ok) throw new Error(body.error || "We couldn’t read this syllabus. Please try again.");
      if (!Array.isArray(body.items)) throw new Error("The syllabus could not be turned into a task list. Please try again.");
      const filename = body.filename || file.name;
      const items = body.items;
      setResult({
        filename,
        items,
        review_count: body.review_count ?? items.filter(needsReview).length,
      });
      setExpandedItems(Object.fromEntries(items.flatMap((item, index) => needsReview(item) ? [[index, true]] : [])));
      setCourseName(filename.replace(/\.pdf$/i, "").replace(/[_-]+/g, " "));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function saveToNextUpCalendar() {
    if (!result || !courseName.trim() || saving || savedCount !== null) return;
    setSaving(true);
    setSaveError("");
    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course_name: courseName, filename: result.filename, items: result.items }),
      });
      const body = (await response.json()) as { saved?: number; error?: string };
      if (!response.ok) throw new Error(body.error || "Could not save coursework to your NextUp calendar.");
      const count = body.saved ?? result.items.length;
      setSavedCount(count);
      window.dispatchEvent(new Event("nextup-tasks-updated"));
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Could not save coursework to your NextUp calendar.");
    } finally {
      setSaving(false);
    }
  }

  function updateItem(index: number, changes: Partial<CourseworkItem>) {
    setResult((current) => {
      if (!current) return current;
      const items = current.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item);
      return { ...current, items, review_count: items.filter(needsReview).length };
    });
    setSaveError("");
  }

  return (
    <section className="mb-7 overflow-hidden rounded-[1.75rem] border border-[#dfe7dd] bg-white shadow-[0_24px_70px_-52px_rgba(29,43,36,0.5)]">
      <div className="grid lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative overflow-hidden bg-[#294b38] px-6 py-7 text-white sm:px-9 sm:py-9">
          <div className="absolute -right-14 -top-16 h-56 w-56 rounded-full border border-white/10" aria-hidden="true" />
          <div className="absolute -right-2 -top-4 h-32 w-32 rounded-full border border-white/10" aria-hidden="true" />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#b9d5bd]">Your semester, in focus</p>
            <h1 className="mt-3 max-w-lg text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">
              Turn a syllabus into your next steps.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-[#d7e5d9] sm:text-base">
              Add a course syllabus and NextUp will map out assignments, exams, and deadlines for you to review.
            </p>
            <div className="mt-7 flex flex-wrap gap-2 text-xs font-medium text-[#e4eee4]">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5">Assignments</span>
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5">Exams</span>
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5">Dates to confirm</span>
            </div>
          </div>
        </div>

        <form onSubmit={extract} className="p-5 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#71907a]">Add a course</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#1d2b24]">Start with your syllabus</h2>
            </div>
            <span className="rounded-full bg-[#eef5ee] px-3 py-1.5 text-xs font-semibold text-[#52715b]">PDF · up to 10 MB</span>
          </div>

          <label
            htmlFor="syllabus-pdf"
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`mt-5 flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-6 text-center transition ${dragging ? "border-[#59846a] bg-[#eff6ef]" : "border-[#cfdacf] bg-[#f8faf7] hover:border-[#8aaa90] hover:bg-[#f3f7f2]"}`}
          >
            <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#4e7659] shadow-sm" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 15.5v2A2.5 2.5 0 007.5 20h9a2.5 2.5 0 002.5-2.5v-2" />
              </svg>
            </span>
            <span className="text-sm font-semibold text-[#304a38]">{file ? file.name : "Drop your syllabus here"}</span>
            <span className="mt-1 text-xs text-[#7c8b80]">or <span className="font-semibold text-[#52715b]">browse files</span></span>
            <input id="syllabus-pdf" type="file" accept="application/pdf,.pdf" onChange={onFileChange} className="sr-only" />
          </label>

          {file ? (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#f3f7f2] px-3.5 py-2.5 text-xs text-[#627569]">
              <span className="truncate">Ready to read · {(file.size / (1024 * 1024)).toFixed(1)} MB</span>
              <button type="button" onClick={() => { setFile(null); setResult(null); }} className="shrink-0 font-semibold text-[#52715b] hover:text-[#294b38]">Remove</button>
            </div>
          ) : null}

          {error ? <p role="alert" className="mt-3 rounded-xl border border-[#eed3ce] bg-[#fff8f6] px-3.5 py-2.5 text-sm text-[#873b31]">{error}</p> : null}

          <button
            type="submit"
            disabled={!file || loading}
            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#395744] px-5 text-sm font-semibold text-white transition hover:bg-[#294335] disabled:cursor-not-allowed disabled:bg-[#aab9ac]"
          >
            {loading ? (
              <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />Reading your syllabus…</>
            ) : "Extract assignments"}
          </button>
          <p className="mt-3 text-center text-xs leading-5 text-[#89968c]">You’ll review every suggested date before using it.</p>
        </form>
      </div>

      {result ? (
        <div className="border-t border-[#e9eee8] bg-[#fbfcfa] p-5 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#71907a]">Coursework preview</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#1d2b24]">Your task list is taking shape.</h2>
              <p className="mt-1 max-w-xl truncate text-sm text-[#7b897f]" title={result.filename}>{result.filename}</p>
            </div>
            <div className="flex gap-2">
              <div className="rounded-xl border border-[#e3eae1] bg-white px-4 py-3">
                <p className="text-xl font-semibold text-[#294b38]">{result.items.length}</p>
                <p className="text-[11px] text-[#77867b]">items found</p>
              </div>
              <div className="rounded-xl border border-[#e3eae1] bg-white px-4 py-3">
                <p className="text-xl font-semibold text-[#a46d32]">{result.review_count}</p>
                <p className="text-[11px] text-[#77867b]">to review</p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#dfe7dd] bg-white p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
            <label className="block flex-1">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#71907a]">Course name</span>
              <input
                value={courseName}
                onChange={(event) => setCourseName(event.target.value)}
                disabled={saving || savedCount !== null}
                maxLength={120}
                placeholder="e.g. Biology 101"
                className="mt-1.5 min-h-11 w-full rounded-xl border border-[#dce3dc] px-3 text-sm text-[#1d2b24] outline-none focus:border-[#7fa486] focus:ring-2 focus:ring-[#dcebdd]"
              />
            </label>
            <div className="w-full sm:w-auto sm:min-w-64">
              <button
                type="button"
                onClick={saveToNextUpCalendar}
                disabled={!canSave || !result.items.length || !courseName.trim() || saving || savedCount !== null}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#395744] px-5 text-sm font-semibold text-white transition hover:bg-[#294335] disabled:cursor-not-allowed disabled:bg-[#aab9ac]"
              >
                {saving ? "Saving coursework…" : savedCount !== null ? `Added ${savedCount} tasks` : "Add to NextUp calendar"}
              </button>
              <p className="mt-1.5 text-center text-[11px] leading-4 text-[#89968c]">
                {canSave ? "Saved only in NextUp. Google Calendar is unchanged." : "Sign in to save these tasks to your calendar."}
              </p>
            </div>
          </div>
          {saveError ? <p role="alert" className="mt-3 rounded-xl border border-[#eed3ce] bg-[#fff8f6] px-3.5 py-2.5 text-sm text-[#873b31]">{saveError}</p> : null}
          {savedCount !== null ? (
            <p role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d7e6d8] bg-[#f1f8f1] px-3.5 py-2.5 text-sm text-[#436a4c]">
              <span>{savedCount} {savedCount === 1 ? "task was" : "tasks were"} added to your NextUp calendar.</span>
              {canSave ? <a href="/dashboard" className="font-semibold underline decoration-[#abc4ad] underline-offset-4">Open calendar</a> : null}
            </p>
          ) : null}

          {result.items.length ? (
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {result.items.map((item, index) => {
                const review = needsReview(item);
                const editorOpen = expandedItems[index] ?? review;
                const exactCandidateDates = item.candidate_dates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
                return (
                  <article key={`${item.title}-${index}`} className="rounded-2xl border border-[#e5ebe3] bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-[#eff5ef] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#52715b]">
                        {displayKind(item.type)}{item.event_kind !== item.type ? ` · ${displayKind(item.event_kind)}` : ""}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${review ? "bg-[#fff3e2] text-[#946221]" : "bg-[#eaf4ec] text-[#477153]"}`}>
                        {review ? "Needs review" : "Date extracted"}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-semibold leading-6 text-[#25382c]">{item.title}</h3>
                    <div className="mt-3 flex items-center gap-2 text-sm font-medium text-[#496451]">
                      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                        <rect x="2.75" y="4.25" width="14.5" height="13" rx="2" />
                        <path strokeLinecap="round" d="M6.25 2.75v3M13.75 2.75v3M3 8h14" />
                      </svg>
                      {formatDueDate(item.due_date)}
                      {item.due_time ? <span className="text-xs font-normal text-[#86948a]">· {item.due_time}{item.timezone ? ` ${item.timezone}` : ""}</span> : null}
                    </div>
                    {item.candidate_dates.length ? <p className="mt-2 text-xs leading-5 text-[#8b672e]">Possible dates: {item.candidate_dates.join(", ")}</p> : null}
                    {item.notes ? <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#7b897f]">{item.notes}</p> : null}
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-[#f0f2ee] pt-3 text-[11px] text-[#89968c]">
                      {item.grade_weight_percent !== null ? <span>{item.grade_weight_percent}% of grade</span> : null}
                      {item.source_pages.length ? <span>Source page{item.source_pages.length > 1 ? "s" : ""} {item.source_pages.join(", ")}</span> : null}
                    </div>

                    <button
                      type="button"
                      aria-expanded={editorOpen}
                      onClick={() => setExpandedItems((current) => ({ ...current, [index]: !editorOpen }))}
                      className="mt-4 text-xs font-semibold text-[#52715b] underline decoration-[#bfd0c1] underline-offset-4 hover:text-[#294b38]"
                    >
                      {editorOpen ? "Hide editor" : "Review and edit details"}
                    </button>

                    {editorOpen ? (
                      <div className="mt-4 grid gap-3 border-t border-[#edf0ec] pt-4 sm:grid-cols-2">
                        <label className="sm:col-span-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Task name</span>
                          <input value={item.title} onChange={(event) => updateItem(index, { title: event.target.value })} disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] px-3 text-sm outline-none focus:border-[#7fa486] disabled:bg-[#f7f9f6]" />
                        </label>
                        <label>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Category</span>
                          <select value={item.type} onChange={(event) => updateItem(index, { type: event.target.value as CourseworkItem["type"] })} disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] bg-white px-3 text-sm disabled:bg-[#f7f9f6]">
                            <option value="homework">Homework</option><option value="exam">Exam</option><option value="quiz">Quiz</option><option value="project">Project</option>
                          </select>
                        </label>
                        <label>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Event type</span>
                          <select value={item.event_kind} onChange={(event) => updateItem(index, { event_kind: event.target.value as CourseworkItem["event_kind"] })} disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] bg-white px-3 text-sm disabled:bg-[#f7f9f6]">
                            <option value="submission">Submission</option><option value="presentation">Presentation</option><option value="exam">Exam</option><option value="quiz">Quiz</option>
                          </select>
                        </label>
                        {exactCandidateDates.length ? (
                          <label className="sm:col-span-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Possible dates · choose one to resolve</span>
                            <select defaultValue="" onChange={(event) => { if (event.target.value) updateItem(index, { due_date: event.target.value, candidate_dates: [] }); }} disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] bg-white px-3 text-sm disabled:bg-[#f7f9f6]">
                              <option value="">Select a suggested date…</option>
                              {exactCandidateDates.map((candidate) => <option key={candidate} value={candidate}>{formatDueDate(candidate)}</option>)}
                            </select>
                          </label>
                        ) : item.candidate_dates.length ? (
                          <p className="sm:col-span-2 rounded-lg bg-[#fff8ed] px-3 py-2 text-xs leading-5 text-[#80642f]">
                            The syllabus lists possible dates as text. Enter the exact confirmed date below to resolve them: {item.candidate_dates.join(", ")}
                          </p>
                        ) : null}
                        <label>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Due date</span>
                          <input type="date" value={item.due_date ?? ""} onChange={(event) => updateItem(index, { due_date: event.target.value || null, ...(event.target.value ? { candidate_dates: [] } : {}) })} disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] px-3 text-sm disabled:bg-[#f7f9f6]" />
                        </label>
                        <label>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Due time</span>
                          <input type="time" value={item.due_time ?? ""} onChange={(event) => updateItem(index, { due_time: event.target.value || null })} disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] px-3 text-sm disabled:bg-[#f7f9f6]" />
                        </label>
                        <label>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Timezone</span>
                          <input value={item.timezone ?? ""} onChange={(event) => updateItem(index, { timezone: event.target.value || null })} placeholder="Not specified" disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] px-3 text-sm disabled:bg-[#f7f9f6]" />
                        </label>
                        <label>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Grade weight (%)</span>
                          <input type="number" min="0" max="100" step="0.1" value={item.grade_weight_percent ?? ""} onChange={(event) => updateItem(index, { grade_weight_percent: event.target.value === "" ? null : Number(event.target.value) })} disabled={savedCount !== null} className="mt-1 min-h-10 w-full rounded-lg border border-[#dce3dc] px-3 text-sm disabled:bg-[#f7f9f6]" />
                        </label>
                        <label className="sm:col-span-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#718077]">Notes from the syllabus</span>
                          <textarea value={item.notes} onChange={(event) => updateItem(index, { notes: event.target.value })} rows={2} disabled={savedCount !== null} className="mt-1 w-full rounded-lg border border-[#dce3dc] px-3 py-2 text-sm leading-5 outline-none focus:border-[#7fa486] disabled:bg-[#f7f9f6]" />
                        </label>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#d8e1d6] bg-white px-5 py-10 text-center">
              <p className="font-semibold text-[#395744]">No coursework items found</p>
              <p className="mt-1 text-sm text-[#7b897f]">Try a text-based syllabus PDF with a schedule or assignment section.</p>
            </div>
          )}

          <p className="mt-4 text-xs text-[#89968c]">Tasks without a confirmed date are saved as coursework but won’t appear on a calendar day yet.</p>
        </div>
      ) : null}
    </section>
  );
}
