-- Comparative Tafseer: synced notes and lectures.
-- Run once in Supabase › SQL Editor (it is safe to run again).
--
-- Each person can READ only their own rows. Nobody writes to the tables
-- directly: every change goes through sync_push(), which checks sizes and
-- keeps whichever copy of an item is newest ("ts" = when it was last edited,
-- in milliseconds). Deleting an account deletes its rows (on delete cascade).

create table if not exists public.notes (
  user_id    uuid    not null references auth.users(id) on delete cascade,
  k          text    not null check (k ~ '^[0-9]{1,3}:[0-9]{1,3}$'),          -- "18:10"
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
