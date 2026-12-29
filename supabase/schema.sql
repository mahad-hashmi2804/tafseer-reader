-- Comparative Tafseer: synced notes and lectures.
-- Run once in Supabase › SQL Editor (it is safe to run again).
--
-- Each person can READ only their own rows. Nobody writes to the tables
-- directly: every change goes through sync_push(), which checks sizes and
-- keeps whichever copy of an item is newest ("ts" = when it was last edited,
-- in milliseconds). Deleting an account deletes its rows (on delete cascade).

create table if not exists public.notes (
  user_id    uuid    not null references auth.users(id) on delete cascade,
  k          text    not null check (k ~ '^[0-9]{1,3}:[0-9]{1,3}(:[a-z_0-9]{1,20}:[0-9]{1,4}|:[0-9]{1,3}-[0-9]{1,3})?$'),   -- "18:10" (ayah), "18:9:tabari:3" (passage) or "18:10:3-5" (words of an ayah)
  body       text    not null default '' check (char_length(body) <= 20000),
  deleted    boolean not null default false,
  ts         bigint  not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, k)
);

create table if not exists public.lectures (
  user_id    uuid    not null references auth.users(id) on delete cascade,
  id         text    not null check (char_length(id) between 1 and 40),
  title      text    not null default '' check (char_length(title) <= 300),
  clips      jsonb   not null default '[]'::jsonb check (jsonb_typeof(clips) = 'array' and pg_column_size(clips) <= 1000000),
  deleted    boolean not null default false,
  ts         bigint  not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists notes_user_updated    on public.notes    (user_id, updated_at);
create index if not exists lectures_user_updated on public.lectures (user_id, updated_at);

alter table public.notes    enable row level security;
alter table public.lectures enable row level security;

drop policy if exists "read own notes"    on public.notes;
drop policy if exists "read own lectures" on public.lectures;
create policy "read own notes"    on public.notes    for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own lectures" on public.lectures for select to authenticated using ((select auth.uid()) = user_id);
-- no insert/update/delete policies: direct writes are refused; use sync_push()

revoke insert, update, delete on public.notes, public.lectures from anon, authenticated;
grant select on public.notes, public.lectures to authenticated;
revoke select on public.notes, public.lectures from anon;

create or replace function public.sync_push(p_notes jsonb, p_lectures jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n_notes int; n_lect int; note_chars bigint; clip_bytes bigint;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if jsonb_typeof(coalesce(p_notes, '[]')) <> 'array' or jsonb_typeof(coalesce(p_lectures, '[]')) <> 'array' then raise exception 'bad request'; end if;
  if jsonb_array_length(coalesce(p_notes, '[]')) > 500 or jsonb_array_length(coalesce(p_lectures, '[]')) > 100 then
    raise exception 'too many changes in one go';
  end if;

  insert into public.notes as t (user_id, k, body, deleted, ts, updated_at)
  select uid, x->>'k', coalesce(x->>'body', ''), coalesce((x->>'deleted')::boolean, false), (x->>'ts')::bigint, now()
  from jsonb_array_elements(coalesce(p_notes, '[]')) as x
  on conflict (user_id, k) do update
    set body = excluded.body, deleted = excluded.deleted, ts = excluded.ts, updated_at = now()
    where t.ts < excluded.ts;

  insert into public.lectures as t (user_id, id, title, clips, deleted, ts, updated_at)
  select uid, x->>'id', coalesce(x->>'title', ''), case when x->'deleted' = 'true'::jsonb then '[]'::jsonb else coalesce(x->'clips', '[]'::jsonb) end,
         coalesce((x->>'deleted')::boolean, false), (x->>'ts')::bigint, now()
  from jsonb_array_elements(coalesce(p_lectures, '[]')) as x
  on conflict (user_id, id) do update
    set title = excluded.title, clips = excluded.clips, deleted = excluded.deleted, ts = excluded.ts, updated_at = now()
    where t.ts < excluded.ts;

  -- per-person limits (open sign-up): 3,000 notes, 10 MB of notes, 200 lectures, 20 MB of lecture clips
  select count(*) filter (where not deleted), coalesce(sum(char_length(body)), 0) into n_notes, note_chars from public.notes where user_id = uid;
  select count(*) filter (where not deleted), coalesce(sum(pg_column_size(clips)), 0) into n_lect, clip_bytes from public.lectures where user_id = uid;
  if n_notes > 3000 or note_chars > 10000000 then raise exception 'note storage limit reached'; end if;
  if n_lect > 200 or clip_bytes > 20000000 then raise exception 'lecture storage limit reached'; end if;
end;
$$;

revoke all on function public.sync_push(jsonb, jsonb) from public, anon;
grant execute on function public.sync_push(jsonb, jsonb) to authenticated;

-- ---- December 2026 additions (also in upgrade-2026-12.sql) ----

-- people who may read the reports (add yourself: insert into public.admins values ('<your user id>');)
create table if not exists public.admins (user_id uuid primary key references auth.users on delete cascade);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

-- ---------- reports: anyone (signed in or not) may send one; only admins can read them ----------
create table if not exists public.reports (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tafsir     text not null,
  surah      int  not null,
  ayah       int  not null,
  seg        text not null default '',
  kind       text not null,
  note       text not null default '',
  text_hash  text not null default '',
  user_id    uuid null references auth.users on delete set null
);
create index if not exists reports_created on public.reports (created_at);
alter table public.reports enable row level security;
drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports" on public.reports for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
revoke insert, update, delete on public.reports from anon, authenticated;
grant select on public.reports to authenticated;

create or replace function public.report_problem(p_tafsir text, p_surah int, p_ayah int, p_seg text, p_kind text, p_note text, p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); recent int;
begin
  if p_kind not in ('meaning', 'missing', 'unclear', 'typo', 'other') then raise exception 'bad kind'; end if;
  if p_surah not between 1 and 114 or p_ayah not between 1 and 286 then raise exception 'bad reference'; end if;
  if char_length(coalesce(p_tafsir, '')) not between 1 and 40 or char_length(coalesce(p_seg, '')) > 40
     or char_length(coalesce(p_note, '')) > 2000 or char_length(coalesce(p_hash, '')) > 40 then raise exception 'too long'; end if;
  -- rate limits: 20 an hour per account; 300 an hour from all signed-out visitors together
  if uid is not null then select count(*) into recent from public.reports where user_id = uid and created_at > now() - interval '1 hour';
    if recent >= 20 then raise exception 'too many reports, try again later'; end if;
  else select count(*) into recent from public.reports where user_id is null and created_at > now() - interval '1 hour';
    if recent >= 300 then raise exception 'too many reports, try again later'; end if;
  end if;
  insert into public.reports (tafsir, surah, ayah, seg, kind, note, text_hash, user_id)
  values (p_tafsir, p_surah, p_ayah, coalesce(p_seg, ''), p_kind, coalesce(p_note, ''), coalesce(p_hash, ''), uid);
end; $$;
revoke all on function public.report_problem(text, int, int, text, text, text, text) from public;
grant execute on function public.report_problem(text, int, int, text, text, text, text) to anon, authenticated;

-- ---------- shared lectures: a read-only snapshot anyone with the link can open ----------
create table if not exists public.shared_lectures (
  id         text primary key check (id ~ '^[A-Za-z0-9_-]{22}$'),
  owner      uuid not null references auth.users on delete cascade,
  title      text not null default '',
  data       jsonb not null,
  created_at timestamptz not null default now(),
  revoked    boolean not null default false
);
create index if not exists shared_owner on public.shared_lectures (owner);
alter table public.shared_lectures enable row level security;
drop policy if exists "open shared lectures" on public.shared_lectures;
create policy "open shared lectures" on public.shared_lectures for select to anon, authenticated using (not revoked);
drop policy if exists "owner sees own shares" on public.shared_lectures;
create policy "owner sees own shares" on public.shared_lectures for select to authenticated using (owner = (select auth.uid()));
revoke insert, update, delete on public.shared_lectures from anon, authenticated;
grant select on public.shared_lectures to anon, authenticated;

create or replace function public.share_lecture(p_id text, p_title text, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if pg_column_size(p_data) > 1000000 then raise exception 'lecture too large to share (1 MB)'; end if;
  select count(*) into n from public.shared_lectures where owner = uid and not revoked;
  if n >= 100 then raise exception 'share limit reached: revoke an old link first'; end if;
  insert into public.shared_lectures (id, owner, title, data) values (p_id, uid, left(coalesce(p_title, ''), 200), p_data);
end; $$;
create or replace function public.revoke_share(p_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.shared_lectures set revoked = true where id = p_id and owner = auth.uid();
end; $$;
revoke all on function public.share_lecture(text, text, jsonb) from public, anon;
revoke all on function public.revoke_share(text) from public, anon;
grant execute on function public.share_lecture(text, text, jsonb) to authenticated;
grant execute on function public.revoke_share(text) to authenticated;

-- ---------- notes on single passages and on part of an ayah (December 2026): the notes table also holds
--            keys like "18:9:tabari:3" (a passage) and "18:10:3-5" (words 3 to 5 of an ayah) ----------
alter table public.notes drop constraint if exists notes_k_check;
alter table public.notes add constraint notes_k_check check (k ~ '^[0-9]{1,3}:[0-9]{1,3}(:[a-z_0-9]{1,20}:[0-9]{1,4}|:[0-9]{1,3}-[0-9]{1,3})?$');
