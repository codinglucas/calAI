-- Daily limit on AI photo analyses (meal photos and nutrition labels).
--
-- Every analysis reserves a row before the AI call. The route releases the
-- row when the analysis fails or finds no food, so only useful answers count.
-- Rows hold no photo data: just who, which day and which mode.
--
-- Users can't read or write the table directly, so they can't reset their own
-- count. They reach it only through the functions below, which act on the
-- caller's own rows (auth.uid()).

create table public.ai_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The calendar day in the user's profile time zone when it was made.
  day date not null,
  mode text not null check (mode in ('meal', 'label')),
  created_at timestamptz not null default now()
);

create index ai_analyses_user_id_day_idx on public.ai_analyses (user_id, day);

alter table public.ai_analyses enable row level security;
-- No policies and no grants: only the security definer functions touch it.
revoke all on public.ai_analyses from public, anon, authenticated;

-- Today's date for the signed-in user, in their profile time zone.
create function private.user_today(p_user_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone p.timezone)::date
  from public.profiles p
  where p.id = p_user_id;
$$;

revoke execute on function private.user_today(uuid) from public, anon, authenticated;

-- Reserves one analysis for today if the user is under p_daily_limit.
-- Returns the reservation id (null when the limit is reached) and how many
-- analyses today has used, including this one.
--
-- The limit comes from the server, which decides it from the user's plan.
-- Calling this directly with a higher limit only uses up the caller's own
-- analyses; it never runs one.
create function public.reserve_analysis(p_mode text, p_daily_limit integer)
returns table (analysis_id uuid, used integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_day date;
  v_used integer;
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  -- Locking the profile row makes one user's simultaneous requests take
  -- turns, so they can't all pass the check before any of them is counted.
  perform 1 from public.profiles where id = v_user_id for update;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  v_day := private.user_today(v_user_id);
  select count(*) into v_used
  from public.ai_analyses a
  where a.user_id = v_user_id and a.day = v_day;

  if v_used >= p_daily_limit then
    return query select null::uuid, v_used;
    return;
  end if;

  insert into public.ai_analyses (user_id, day, mode)
  values (v_user_id, v_day, p_mode)
  returning id into v_id;

  return query select v_id, v_used + 1;
end;
$$;

-- Gives back a reservation. Only the server knows the id of a reservation it
-- made, so users can't refund analyses that ran through the app.
create function public.release_analysis(p_analysis_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.ai_analyses
  where id = p_analysis_id and user_id = auth.uid();
$$;

-- How many analyses the signed-in user has used today.
create function public.analyses_used_today()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.ai_analyses a
  where a.user_id = auth.uid() and a.day = private.user_today(auth.uid());
$$;

revoke execute on function public.reserve_analysis(text, integer) from public, anon;
revoke execute on function public.release_analysis(uuid) from public, anon;
revoke execute on function public.analyses_used_today() from public, anon;
grant execute on function public.reserve_analysis(text, integer) to authenticated;
grant execute on function public.release_analysis(uuid) to authenticated;
grant execute on function public.analyses_used_today() to authenticated;
