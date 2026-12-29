-- Comparative Tafseer: problem reports and read-only shared lectures (added December 2026).
-- Safe to run more than once. Already ran schema.sql before? Run just this file in the SQL Editor.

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
