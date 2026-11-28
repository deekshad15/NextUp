create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  term text,
  created_at timestamptz not null default now(),
  constraint courses_id_user_id_key unique (id, user_id)
);

create table public.syllabi (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  filename text not null,
  extracted_text text not null,
  raw_response jsonb not null,
  created_at timestamptz not null default now(),
  constraint syllabi_id_course_id_user_id_key unique (id, course_id, user_id),
  constraint syllabi_course_user_id_fkey
    foreign key (course_id, user_id)
    references public.courses (id, user_id)
    on delete cascade
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null,
  syllabus_id uuid not null,
  title text not null,
  "type" text not null check ("type" in ('exam', 'homework', 'quiz', 'project')),
  event_kind text not null check (event_kind in ('submission', 'presentation', 'exam', 'quiz')),
  due_date date,
  due_time time without time zone,
  timezone text,
  grade_weight_percent numeric,
  candidate_dates text[] not null default '{}',
  source_pages integer[] not null default '{}',
  notes text not null,
  status text not null default 'suggested' check (status in ('suggested', 'confirmed', 'done')),
  calendar_event_id text,
  confirmed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint tasks_course_user_id_fkey
    foreign key (course_id, user_id)
    references public.courses (id, user_id)
    on delete cascade,
  constraint tasks_syllabus_course_user_id_fkey
    foreign key (syllabus_id, course_id, user_id)
    references public.syllabi (id, course_id, user_id)
    on delete cascade
);

-- Deleting an auth user removes all their data. Deleting a course cascades to
-- its syllabi and tasks; deleting a syllabus cascades to its source tasks.
create index courses_user_created_at_idx
  on public.courses (user_id, created_at desc);
create index syllabi_course_user_idx
  on public.syllabi (course_id, user_id);
create index syllabi_user_created_at_idx
  on public.syllabi (user_id, created_at desc);
create index tasks_course_user_idx
  on public.tasks (course_id, user_id);
create index tasks_syllabus_course_user_idx
  on public.tasks (syllabus_id, course_id, user_id);
create index tasks_user_status_due_date_idx
  on public.tasks (user_id, status, due_date);

alter table public.courses enable row level security;
alter table public.syllabi enable row level security;
alter table public.tasks enable row level security;

revoke all on table public.courses, public.syllabi, public.tasks from anon, authenticated;
grant select, insert, update, delete on table public.courses, public.syllabi, public.tasks to authenticated;

create policy courses_select_own
  on public.courses for select to authenticated
  using (user_id = (select auth.uid()));
create policy courses_insert_own
  on public.courses for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy courses_update_own
  on public.courses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy courses_delete_own
  on public.courses for delete to authenticated
  using (user_id = (select auth.uid()));

create policy syllabi_select_own
  on public.syllabi for select to authenticated
  using (user_id = (select auth.uid()));
create policy syllabi_insert_own
  on public.syllabi for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy syllabi_update_own
  on public.syllabi for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy syllabi_delete_own
  on public.syllabi for delete to authenticated
  using (user_id = (select auth.uid()));

create policy tasks_select_own
  on public.tasks for select to authenticated
  using (user_id = (select auth.uid()));
create policy tasks_insert_own
  on public.tasks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy tasks_update_own
  on public.tasks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy tasks_delete_own
  on public.tasks for delete to authenticated
  using (user_id = (select auth.uid()));

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- Profiles remain inaccessible to browser roles. This trigger only keeps its
-- existing timestamp current when the server updates the refresh token.
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
