begin;

create extension if not exists pgtap with schema extensions;

select plan(56);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data
) values
  ('00000000-0000-0000-0000-00000000000a', 'authenticated', 'authenticated', 'rls-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('00000000-0000-0000-0000-00000000000b', 'authenticated', 'authenticated', 'rls-b@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}');

insert into public.courses (id, user_id, name, term) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'A course', 'Fall');
insert into public.syllabi (id, course_id, user_id, filename, extracted_text, raw_response) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'a.pdf', 'A extracted text', '{"items":[]}');
insert into public.tasks (
  id, user_id, course_id, syllabus_id, title, "type", event_kind, notes
) values (
  '30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a',
  '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  'A task', 'homework', 'submission', 'A notes'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

select is((select count(*)::int from public.courses where id = '10000000-0000-0000-0000-000000000001'), 1, 'A can read A courses');
select is((select count(*)::int from public.syllabi where id = '20000000-0000-0000-0000-000000000001'), 1, 'A can read A syllabi');
select is((select count(*)::int from public.tasks where id = '30000000-0000-0000-0000-000000000001'), 1, 'A can read A tasks');

select lives_ok($$update public.courses set name = 'A updated course' where id = '10000000-0000-0000-0000-000000000001'$$, 'A can update A course');
select lives_ok($$update public.syllabi set extracted_text = 'A updated text' where id = '20000000-0000-0000-0000-000000000001'$$, 'A can update A syllabus');
select lives_ok($$update public.tasks set notes = 'A updated notes', updated_at = '2000-01-01' where id = '30000000-0000-0000-0000-000000000001'$$, 'A can update A task');
select ok((select updated_at > '2000-01-01'::timestamptz from public.tasks where id = '30000000-0000-0000-0000-000000000001'), 'task updated_at is maintained');

select lives_ok($$insert into public.courses (id, user_id, name) values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'A new course')$$, 'A can insert A course');
select lives_ok($$insert into public.syllabi (id, course_id, user_id, filename, extracted_text, raw_response) values ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'a-new.pdf', 'text', '{"items":[]}')$$, 'A can insert A syllabus');
select lives_ok($$insert into public.tasks (id, user_id, course_id, syllabus_id, title, "type", event_kind, notes) values ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'A new task', 'quiz', 'quiz', '')$$, 'A can insert A task');
select lives_ok($$delete from public.tasks where id = '30000000-0000-0000-0000-000000000002'$$, 'A can delete A task');
select lives_ok($$delete from public.syllabi where id = '20000000-0000-0000-0000-000000000002'$$, 'A can delete A syllabus');
select lives_ok($$delete from public.courses where id = '10000000-0000-0000-0000-000000000002'$$, 'A can delete A course');
select is((select count(*)::int from public.courses where id = '10000000-0000-0000-0000-000000000002'), 0, 'A course deletion is visible to A');
select is((select count(*)::int from public.syllabi where id = '20000000-0000-0000-0000-000000000002'), 0, 'A syllabus deletion is visible to A');
select is((select count(*)::int from public.tasks where id = '30000000-0000-0000-0000-000000000002'), 0, 'A task deletion is visible to A');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';

select is((select count(*)::int from public.courses where id = '10000000-0000-0000-0000-000000000001'), 0, 'B cannot read A courses');
select is((select count(*)::int from public.syllabi where id = '20000000-0000-0000-0000-000000000001'), 0, 'B cannot read A syllabi');
select is((select count(*)::int from public.tasks where id = '30000000-0000-0000-0000-000000000001'), 0, 'B cannot read A tasks');
select throws_ok($$insert into public.courses (id, user_id, name) values ('90000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'B spoofed course')$$, '42501', null, 'B cannot insert a course owned by A');
select throws_ok($$insert into public.syllabi (id, course_id, user_id, filename, extracted_text, raw_response) values ('90000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'spoofed.pdf', 'text', '{"items":[]}')$$, '42501', null, 'B cannot insert a syllabus owned by A');
select throws_ok($$insert into public.tasks (id, user_id, course_id, syllabus_id, title, "type", event_kind, notes) values ('90000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'B spoofed task', 'homework', 'submission', '')$$, '42501', null, 'B cannot insert a task owned by A');

select lives_ok($$update public.courses set name = 'B tried to change A' where id = '10000000-0000-0000-0000-000000000001'$$, 'B update of A course affects no row');
select lives_ok($$delete from public.courses where id = '10000000-0000-0000-0000-000000000001'$$, 'B delete of A course affects no row');
select lives_ok($$update public.syllabi set extracted_text = 'B tried to change A' where id = '20000000-0000-0000-0000-000000000001'$$, 'B update of A syllabus affects no row');
select lives_ok($$delete from public.syllabi where id = '20000000-0000-0000-0000-000000000001'$$, 'B delete of A syllabus affects no row');
select lives_ok($$update public.tasks set notes = 'B tried to change A' where id = '30000000-0000-0000-0000-000000000001'$$, 'B update of A task affects no row');
select lives_ok($$delete from public.tasks where id = '30000000-0000-0000-0000-000000000001'$$, 'B delete of A task affects no row');

select lives_ok($$insert into public.courses (id, user_id, name) values ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', 'B course')$$, 'B can insert B course');
select lives_ok($$insert into public.syllabi (id, course_id, user_id, filename, extracted_text, raw_response) values ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', 'b.pdf', 'B text', '{"items":[]}')$$, 'B can insert B syllabus');
select lives_ok($$insert into public.tasks (id, user_id, course_id, syllabus_id, title, "type", event_kind, notes) values ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'B task', 'project', 'presentation', '')$$, 'B can insert B task');
select is((select count(*)::int from public.courses where id = '10000000-0000-0000-0000-000000000003'), 1, 'B can read B course');
select is((select count(*)::int from public.syllabi where id = '20000000-0000-0000-0000-000000000003'), 1, 'B can read B syllabus');
select is((select count(*)::int from public.tasks where id = '30000000-0000-0000-0000-000000000003'), 1, 'B can read B task');
select lives_ok($$update public.courses set name = 'B updated course' where id = '10000000-0000-0000-0000-000000000003'$$, 'B can update B course');
select lives_ok($$update public.syllabi set extracted_text = 'B updated text' where id = '20000000-0000-0000-0000-000000000003'$$, 'B can update B syllabus');
select lives_ok($$update public.tasks set notes = 'B updated notes' where id = '30000000-0000-0000-0000-000000000003'$$, 'B can update B task');
select lives_ok($$delete from public.tasks where id = '30000000-0000-0000-0000-000000000003'$$, 'B can delete B task');
select lives_ok($$delete from public.syllabi where id = '20000000-0000-0000-0000-000000000003'$$, 'B can delete B syllabus');
select lives_ok($$delete from public.courses where id = '10000000-0000-0000-0000-000000000003'$$, 'B can delete B course');
select is((select count(*)::int from public.courses where id = '10000000-0000-0000-0000-000000000003'), 0, 'B course deletion is visible to B');
select is((select count(*)::int from public.syllabi where id = '20000000-0000-0000-0000-000000000003'), 0, 'B syllabus deletion is visible to B');
select is((select count(*)::int from public.tasks where id = '30000000-0000-0000-0000-000000000003'), 0, 'B task deletion is visible to B');

select lives_ok($$insert into public.courses (id, user_id, name) values ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000b', 'B other course')$$, 'B can insert a second own course for relationship tests');
select lives_ok($$insert into public.syllabi (id, course_id, user_id, filename, extracted_text, raw_response) values ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000b', 'b-other.pdf', 'B other text', '{"items":[]}')$$, 'B can insert a second own syllabus');
select lives_ok($$insert into public.courses (id, user_id, name) values ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b', 'B third course')$$, 'B can insert another own course');
select lives_ok($$insert into public.syllabi (id, course_id, user_id, filename, extracted_text, raw_response) values ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b', 'b-third.pdf', 'B third text', '{"items":[]}')$$, 'B can insert another own syllabus');
select throws_ok($$insert into public.syllabi (id, course_id, user_id, filename, extracted_text, raw_response) values ('91000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'cross-user.pdf', 'text', '{"items":[]}')$$, '23503', null, 'B cannot link a syllabus to A course');
select throws_ok($$insert into public.tasks (id, user_id, course_id, syllabus_id, title, "type", event_kind, notes) values ('91000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'Cross-user syllabus', 'homework', 'submission', '')$$, '23503', null, 'B cannot link a task to A syllabus');
select throws_ok($$insert into public.tasks (id, user_id, course_id, syllabus_id, title, "type", event_kind, notes) values ('91000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', 'Cross-user course', 'homework', 'submission', '')$$, '23503', null, 'B cannot link a task to A course');
select throws_ok($$insert into public.tasks (id, user_id, course_id, syllabus_id, title, "type", event_kind, notes) values ('91000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000005', 'Mismatched course', 'homework', 'submission', '')$$, '23503', null, 'B cannot link a task to a syllabus for another B course');
select throws_ok($$insert into public.tasks (id, user_id, course_id, syllabus_id, title, "type", event_kind, notes, status) values ('91000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000004', 'Invalid status', 'homework', 'submission', '', 'archived')$$, '23514', null, 'task status is restricted to the supported values');
select throws_ok($$select google_refresh_token from public.profiles limit 1$$, '42501', null, 'authenticated B cannot read profile refresh tokens');

reset role;
select is((select name from public.courses where id = '10000000-0000-0000-0000-000000000001'), 'A updated course', 'B did not modify or delete A course');
select is((select extracted_text from public.syllabi where id = '20000000-0000-0000-0000-000000000001'), 'A updated text', 'B did not modify or delete A syllabus');
select is((select notes from public.tasks where id = '30000000-0000-0000-0000-000000000001'), 'A updated notes', 'B did not modify or delete A task');

select * from finish();
rollback;
