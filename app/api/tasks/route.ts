import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const taskTypes = new Set(["exam", "homework", "quiz", "project"]);
const eventKinds = new Set(["submission", "presentation", "exam", "quiz"]);

type ParsedTask = {
  title: string;
  type: string;
  event_kind: string;
  due_date: string | null;
  due_time: string | null;
  timezone: string | null;
  grade_weight_percent: number | null;
  candidate_dates: string[];
  source_pages: number[];
  notes: string;
};

function isParsedTask(value: unknown): value is ParsedTask {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.title === "string" && item.title.length > 0 &&
    taskTypes.has(String(item.type)) && eventKinds.has(String(item.event_kind)) &&
    (item.due_date === null || (typeof item.due_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.due_date))) &&
    (item.due_time === null || (typeof item.due_time === "string" && /^\d{2}:\d{2}(:\d{2})?$/.test(item.due_time))) &&
    (item.timezone === null || typeof item.timezone === "string") &&
    (item.grade_weight_percent === null || typeof item.grade_weight_percent === "number") &&
    Array.isArray(item.candidate_dates) && item.candidate_dates.every((date) => typeof date === "string") &&
    Array.isArray(item.source_pages) && item.source_pages.every(Number.isInteger) &&
    typeof item.notes === "string";
}

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your NextUp calendar." }, { status: 401 });

  const { data, error } = await supabase
    .from("tasks")
    .select("id,title,type,event_kind,due_date,due_time,timezone,notes,status,courses(name)")
    .eq("user_id", user.id)
    .order("due_date", { ascending: true, nullsFirst: false });

  if (error) {
    return NextResponse.json({ error: "Could not load your NextUp calendar." }, { status: 500 });
  }

  const tasks = (data ?? []).map((task) => {
    const relation = task.courses as unknown as { name: string } | { name: string }[] | null;
    const course = Array.isArray(relation) ? relation[0] : relation;
    return { ...task, course_name: course?.name ?? "Course" };
  });

  return NextResponse.json({ tasks }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to reset your NextUp calendar." }, { status: 401 });

  const { data, error } = await supabase
    .from("courses")
    .delete()
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: "Could not reset your NextUp calendar." }, { status: 500 });
  }

  return NextResponse.json({ deletedCourses: data?.length ?? 0 });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to save coursework to your NextUp calendar." }, { status: 401 });

  let body: { course_name?: unknown; filename?: unknown; items?: unknown };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object") {
      return NextResponse.json({ error: "The coursework data could not be read." }, { status: 400 });
    }
    body = parsed as { course_name?: unknown; filename?: unknown; items?: unknown };
  } catch {
    return NextResponse.json({ error: "The coursework data could not be read." }, { status: 400 });
  }

  const courseName = typeof body.course_name === "string" ? body.course_name.trim().slice(0, 120) : "";
  const filename = typeof body.filename === "string" ? body.filename.trim().slice(0, 255) : "";
  const items = Array.isArray(body.items) ? body.items : [];
  if (!courseName || !filename || !items.length || items.length > 200 || !items.every(isParsedTask)) {
    return NextResponse.json({ error: "Course name and valid extracted coursework are required." }, { status: 400 });
  }

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .insert({ user_id: user.id, name: courseName })
    .select("id")
    .single();
  if (courseError || !course) {
    return NextResponse.json({ error: "Could not create this course." }, { status: 500 });
  }

  const { data: syllabus, error: syllabusError } = await supabase
    .from("syllabi")
    .insert({
      course_id: course.id,
      user_id: user.id,
      filename,
      extracted_text: "",
      raw_response: { items },
    })
    .select("id")
    .single();
  if (syllabusError || !syllabus) {
    await supabase.from("courses").delete().eq("id", course.id).eq("user_id", user.id);
    return NextResponse.json({ error: "Could not save this syllabus." }, { status: 500 });
  }

  const rows = (items as ParsedTask[]).map((item) => ({
    user_id: user.id,
    course_id: course.id,
    syllabus_id: syllabus.id,
    title: item.title,
    type: item.type,
    event_kind: item.event_kind,
    due_date: item.due_date,
    due_time: item.due_time,
    timezone: item.timezone,
    grade_weight_percent: item.grade_weight_percent,
    candidate_dates: item.candidate_dates,
    source_pages: item.source_pages,
    notes: item.notes,
    status: "suggested",
  }));
  const { error: taskError } = await supabase.from("tasks").insert(rows);
  if (taskError) {
    await supabase.from("courses").delete().eq("id", course.id).eq("user_id", user.id);
    return NextResponse.json({ error: "Could not add these tasks to your calendar." }, { status: 500 });
  }

  return NextResponse.json({ saved: rows.length }, { status: 201 });
}
