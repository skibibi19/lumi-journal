-- ============================================================
-- LUMI // SUPABASE POSTGRES SCHEMA + RLS POLICIES + STORAGE
-- Paste this entire file into: Supabase Dashboard -> SQL Editor -> Run
-- Follows Supabase best practices: TO authenticated, (select auth.uid()),
-- USING + WITH CHECK on UPDATE, and full Storage upsert policies.
-- ============================================================

-- 1. PROFILES (per-user calorie & macro goals)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default 'Bạn',
  daily_calorie_goal integer not null default 2000,
  protein_goal integer not null default 110,
  carbs_goal integer not null default 230,
  fat_goal integer not null default 65,
  macro_split jsonb,
  biometrics jsonb,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Auto-create a profile row on signup (trigger only, revoke public RPC execution)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', 'Bạn'))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


-- 2. LOG ENTRIES (meals + Instant photo moments)
create table if not exists public.log_entries (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('meal', 'moment', 'workout')),
  date text not null, -- YYYY-MM-DD
  created_at timestamptz not null default now(),
  title text not null,
  portion_description text,
  note text,
  photo_url text,
  location text,
  mood text,
  accent_bg1 text,
  accent_bg2 text,
  accent_emoji text,
  calories integer,
  meal_category text,
  protein integer,
  carbs integer,
  fat integer,
  ai_estimated boolean default false,
  is_favorite boolean default false,
  workout jsonb
);

create index if not exists idx_log_entries_user_date
  on public.log_entries (user_id, date desc, created_at desc);

alter table public.log_entries enable row level security;

drop policy if exists "entries_select_own" on public.log_entries;
create policy "entries_select_own" on public.log_entries
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "entries_insert_own" on public.log_entries;
create policy "entries_insert_own" on public.log_entries
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "entries_update_own" on public.log_entries;
create policy "entries_update_own" on public.log_entries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "entries_delete_own" on public.log_entries;
create policy "entries_delete_own" on public.log_entries
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- 3. DIARY ENTRIES (one reflection entry per user per date)
create table if not exists public.diary_entries (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date text not null, -- YYYY-MM-DD
  updated_at timestamptz not null default now(),
  title text not null,
  content text not null default '',
  mood text not null default 'calm',
  tag text not null default 'Hằng ngày',
  highlight text,
  photo_url text,
  unique (user_id, date)
);

create index if not exists idx_diary_entries_user_date
  on public.diary_entries (user_id, date desc);

alter table public.diary_entries enable row level security;

drop policy if exists "diaries_select_own" on public.diary_entries;
create policy "diaries_select_own" on public.diary_entries
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "diaries_insert_own" on public.diary_entries;
create policy "diaries_insert_own" on public.diary_entries
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "diaries_update_own" on public.diary_entries;
create policy "diaries_update_own" on public.diary_entries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "diaries_delete_own" on public.diary_entries;
create policy "diaries_delete_own" on public.diary_entries
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- 4. CHAT MESSAGES (Lumi AI history)
create table if not exists public.chat_messages (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now(),
  mode text,
  sources jsonb
);

create index if not exists idx_chat_messages_user_time
  on public.chat_messages (user_id, created_at asc);

alter table public.chat_messages enable row level security;

drop policy if exists "chats_select_own" on public.chat_messages;
create policy "chats_select_own" on public.chat_messages
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "chats_insert_own" on public.chat_messages;
create policy "chats_insert_own" on public.chat_messages
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "chats_update_own" on public.chat_messages;
create policy "chats_update_own" on public.chat_messages
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "chats_delete_own" on public.chat_messages;
create policy "chats_delete_own" on public.chat_messages
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- 5. DAILY STEPS (manual or AI-parsed from Garmin screenshot)
create table if not exists public.daily_steps (
  user_id uuid not null references auth.users (id) on delete cascade,
  date text not null,
  steps integer not null default 0 check (steps >= 0),
  source text not null default 'manual' check (source in ('manual', 'ai')),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.daily_steps enable row level security;

drop policy if exists "steps_select_own" on public.daily_steps;
create policy "steps_select_own" on public.daily_steps
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "steps_insert_own" on public.daily_steps;
create policy "steps_insert_own" on public.daily_steps
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "steps_update_own" on public.daily_steps;
create policy "steps_update_own" on public.daily_steps
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "steps_delete_own" on public.daily_steps;
create policy "steps_delete_own" on public.daily_steps
  for delete to authenticated
  using ((select auth.uid()) = user_id);


-- 6. PRIVATE STRAVA OAUTH TOKENS (Edge Function service_role only; zero client policies)
create table if not exists public.strava_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  athlete_id bigint,
  athlete_name text,
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,
  updated_at timestamptz not null default now()
);

alter table public.strava_connections enable row level security;
revoke all on public.strava_connections from anon, authenticated;


-- 7. PER-ACCOUNT DATABASE & PHOTO BACKUPS
insert into storage.buckets (id, name, public)
values ('lumi-photos-backups', 'lumi-photos-backups', false)
on conflict (id) do nothing;

create table if not exists public.account_backups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  backup_type text not null default 'manual' check (backup_type in ('manual', 'auto', 'pre_restore')),
  label text,
  snapshot jsonb not null,
  photo_manifest jsonb not null default '[]'::jsonb,
  entry_count integer not null default 0,
  diary_count integer not null default 0,
  chat_count integer not null default 0,
  step_days_count integer not null default 0,
  photo_count integer not null default 0,
  total_photo_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_account_backups_user_time
  on public.account_backups (user_id, created_at desc);

alter table public.account_backups enable row level security;

drop policy if exists "backups_select_own" on public.account_backups;
create policy "backups_select_own" on public.account_backups
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "backups_delete_own" on public.account_backups;
create policy "backups_delete_own" on public.account_backups
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "lumi_backups_read_own" on storage.objects;
create policy "lumi_backups_read_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lumi-photos-backups'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );


-- 8. STORAGE BUCKET FOR INSTANT & MEAL PHOTOS
-- Full SELECT + INSERT + UPDATE + DELETE policies so upsert: true works cleanly
insert into storage.buckets (id, name, public)
values ('lumi-photos', 'lumi-photos', true)
on conflict (id) do nothing;

drop policy if exists "lumi_photos_read" on storage.objects;
create policy "lumi_photos_read" on storage.objects
  for select
  using (bucket_id = 'lumi-photos');

drop policy if exists "lumi_photos_insert_own" on storage.objects;
create policy "lumi_photos_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'lumi-photos'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

drop policy if exists "lumi_photos_update_own" on storage.objects;
create policy "lumi_photos_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'lumi-photos'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'lumi-photos'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

drop policy if exists "lumi_photos_delete_own" on storage.objects;
create policy "lumi_photos_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'lumi-photos'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );


-- 9. EXERCISE CATALOG (canonical gym/cardio movements + learned aliases)
create table if not exists public.exercise_catalog (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  canonical_name text not null,
  muscle_group text not null default 'other',
  equipment text not null default 'other',
  aliases jsonb not null default '[]'::jsonb,
  is_custom boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.exercise_catalog enable row level security;

drop policy if exists "ex_sel" on public.exercise_catalog;
create policy "ex_sel" on public.exercise_catalog for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "ex_ins" on public.exercise_catalog;
create policy "ex_ins" on public.exercise_catalog for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "ex_upd" on public.exercise_catalog;
create policy "ex_upd" on public.exercise_catalog for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "ex_del" on public.exercise_catalog;
create policy "ex_del" on public.exercise_catalog for delete to authenticated using ((select auth.uid()) = user_id);


-- 10. STRENGTH SESSIONS (structured sets/reps/weight + PR + volume)
create table if not exists public.strength_sessions (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  date text not null,
  title text not null,
  split_day text,
  exercises jsonb not null default '[]'::jsonb,
  total_volume integer not null default 0,
  estimated_calories integer not null default 0,
  duration_min integer not null default 45,
  linked_entry_id text,
  photo_url text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_strength_user_date on public.strength_sessions (user_id, date desc);

alter table public.strength_sessions enable row level security;

drop policy if exists "str_sel" on public.strength_sessions;
create policy "str_sel" on public.strength_sessions for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "str_ins" on public.strength_sessions;
create policy "str_ins" on public.strength_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "str_upd" on public.strength_sessions;
create policy "str_upd" on public.strength_sessions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "str_del" on public.strength_sessions;
create policy "str_del" on public.strength_sessions for delete to authenticated using ((select auth.uid()) = user_id);


-- 11. WEEKLY WORKOUT PLAN (T2-CN split schedule)
create table if not exists public.workout_plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  schedule jsonb not null default '{}'::jsonb,
  reminder_time text not null default '17:30',
  updated_at timestamptz not null default now()
);

alter table public.workout_plans enable row level security;

drop policy if exists "wp_sel" on public.workout_plans;
create policy "wp_sel" on public.workout_plans for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "wp_ins" on public.workout_plans;
create policy "wp_ins" on public.workout_plans for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "wp_upd" on public.workout_plans;
create policy "wp_upd" on public.workout_plans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "wp_del" on public.workout_plans;
create policy "wp_del" on public.workout_plans for delete to authenticated using ((select auth.uid()) = user_id);


-- 12. DAILY MORNING WEIGHTS (for Adaptive TDEE)
create table if not exists public.daily_weights (
  user_id uuid not null references auth.users (id) on delete cascade,
  date text not null,
  weight_kg numeric(5,2) not null check (weight_kg > 20 and weight_kg < 300),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.daily_weights enable row level security;

drop policy if exists "wt_sel" on public.daily_weights;
create policy "wt_sel" on public.daily_weights for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "wt_ins" on public.daily_weights;
create policy "wt_ins" on public.daily_weights for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "wt_upd" on public.daily_weights;
create policy "wt_upd" on public.daily_weights for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "wt_del" on public.daily_weights;
create policy "wt_del" on public.daily_weights for delete to authenticated using ((select auth.uid()) = user_id);


-- 13. SAFE ACCOUNT DELETION RPC (required for Google Play Store)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.chat_messages where user_id = v_uid;
  delete from public.diary_entries where user_id = v_uid;
  delete from public.log_entries where user_id = v_uid;
  delete from public.daily_steps where user_id = v_uid;
  delete from public.daily_weights where user_id = v_uid;
  delete from public.strength_sessions where user_id = v_uid;
  delete from public.exercise_catalog where user_id = v_uid;
  delete from public.workout_plans where user_id = v_uid;
  delete from public.account_backups where user_id = v_uid;
  delete from public.strava_connections where user_id = v_uid;
  delete from public.profiles where id = v_uid;

  delete from storage.objects
  where bucket_id in ('lumi-photos', 'lumi-photos-backups')
    and (storage.foldername(name))[1] = v_uid::text;

  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
