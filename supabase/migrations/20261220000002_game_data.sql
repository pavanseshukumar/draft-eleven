-- Draft XI — per-user game data with database-level rule enforcement.

create table public.positions (
  id          text primary key,
  label       text not null,
  requirement text not null,
  sort_order  int  not null unique
);

insert into public.positions (id, label, requirement, sort_order) values
  ('opener-1',     'Opening Batter 1',    'opener',       1),
  ('opener-2',     'Opening Batter 2',    'opener',       2),
  ('top-order',    'Top-order Batter',    'topOrder',     3),
  ('middle-order', 'Middle-order Batter', 'middleOrder',  4),
  ('finisher',     'Finisher',            'finisher',     5),
  ('all-rounder',  'All-rounder',         'allRounder',   6),
  ('wicketkeeper', 'Wicketkeeper',        'wicketkeeper', 7),
  ('fast-1',       'Fast Bowler 1',       'paceBowler',   8),
  ('fast-2',       'Fast Bowler 2',       'paceBowler',   9),
  ('spinner',      'Spinner',             'spinBowler',   10),
  ('bowler',       'Bowler',              'bowler',       11);

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Manager',
  created_at   timestamptz not null default now()
);

create table public.draft_sessions (
  id         uuid primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  seed       bigint not null,
  status     text not null check (status in ('in-progress', 'complete', 'exhausted', 'abandoned')),
  created_at timestamptz not null,
  updated_at timestamptz not null
);

-- Every roll is persisted the moment it is generated, so it cannot be re-rolled by reloading.
create table public.draft_rolls (
  draft_id    uuid not null references public.draft_sessions (id) on delete cascade,
  roll_index  int  not null check (roll_index >= 0 and roll_index < 25),
  team_id     text not null,
  season      int  not null,
  team_name   text not null,
  rolled_at   timestamptz not null,
  resolution  text not null check (resolution in ('pending', 'selected', 'skipped')),
  skip_reason text,
  position_id text references public.positions (id),
  player_key  text,
  resolved_at timestamptz,
  primary key (draft_id, roll_index),
  foreign key (team_id, season) references public.team_seasons (team_id, season),
  check ((resolution = 'skipped') = (skip_reason is not null)),
  check ((resolution = 'selected') = (position_id is not null))
);

-- At most one unresolved roll per draft.
create unique index draft_rolls_one_pending on public.draft_rolls (draft_id) where resolution = 'pending';

create table public.draft_selections (
  draft_id    uuid not null references public.draft_sessions (id) on delete cascade,
  position_id text not null references public.positions (id),
  player_id   text not null,
  team_id     text not null,
  season      int  not null,
  roll_index  int  not null,
  selected_at timestamptz not null,
  snapshot    jsonb not null,
  primary key (draft_id, position_id),                 -- a position is filled once
  unique (draft_id, player_id),                        -- a player appears once
  unique (draft_id, roll_index),                       -- one selection per roll
  foreign key (player_id, team_id, season)             -- the player really played for that team that season
    references public.player_seasons (player_id, team_id, season),
  foreign key (draft_id, roll_index) references public.draft_rolls (draft_id, roll_index)
);

-- The selection must come from the team and season of its roll, and the XI may hold at most four overseas players.
create function public.enforce_selection_rules() returns trigger
language plpgsql as $$
declare
  roll_team text;
  roll_season int;
  overseas_count int;
begin
  select team_id, season into roll_team, roll_season
    from public.draft_rolls where draft_id = new.draft_id and roll_index = new.roll_index;
  if roll_team is distinct from new.team_id or roll_season is distinct from new.season then
    raise exception 'Selection must come from the rolled team and season (% %)', roll_team, roll_season;
  end if;

  select count(*) into overseas_count
    from public.draft_selections s
    join public.players p on p.id = s.player_id
   where s.draft_id = new.draft_id
     and p.overseas_status = 'overseas'
     and not (s.position_id = new.position_id);
  if exists (select 1 from public.players where id = new.player_id and overseas_status = 'overseas') then
    overseas_count := overseas_count + 1;
  end if;
  if overseas_count > 4 then
    raise exception 'An XI may contain at most four overseas players';
  end if;
  return new;
end;
$$;

create trigger draft_selections_rules
  before insert or update on public.draft_selections
  for each row execute function public.enforce_selection_rules();

-- Selections are permanent in the standard game mode.
create function public.forbid_selection_change() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' or new.player_id <> old.player_id or new.position_id <> old.position_id then
    raise exception 'Selections cannot be replaced or removed';
  end if;
  return new;
end;
$$;

create trigger draft_selections_immutable
  before update or delete on public.draft_selections
  for each row execute function public.forbid_selection_change();

create table public.campaigns (
  id          uuid primary key,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  draft_id    uuid not null references public.draft_sessions (id),
  team_name   text not null,
  seed        bigint not null,
  status      text not null check (status in ('in-progress', 'perfect', 'ended', 'abandoned')),
  reference   jsonb not null,
  xi_snapshot jsonb not null,
  created_at  timestamptz not null,
  updated_at  timestamptz not null
);

create table public.fixtures (
  campaign_id       uuid not null references public.campaigns (id) on delete cascade,
  match_no          int  not null check (match_no between 1 and 14),
  opponent_team_id  text not null,
  opponent_season   int  not null,
  opponent_snapshot jsonb not null,
  venue             text not null check (venue in ('home', 'away')),
  pitch             text not null check (pitch in ('balanced', 'flat', 'slow', 'green')),
  seed              bigint not null,
  status            text not null check (status in ('upcoming', 'won', 'lost', 'not-played')),
  played_at         timestamptz,
  primary key (campaign_id, match_no),
  unique (campaign_id, opponent_team_id, opponent_season),
  foreign key (opponent_team_id, opponent_season) references public.team_seasons (team_id, season)
);

-- Simulated results. These are game simulations, never real IPL results.
create table public.match_results (
  campaign_id    uuid not null,
  match_no       int  not null,
  winner         text not null check (winner in ('A', 'B')),
  margin         text not null,
  engine_version text not null,
  result         jsonb not null,
  played_at      timestamptz not null,
  primary key (campaign_id, match_no),
  foreign key (campaign_id, match_no) references public.fixtures (campaign_id, match_no) on delete cascade
);

create table public.user_achievements (
  profile_id     uuid not null references public.profiles (id) on delete cascade,
  achievement_id text not null,
  unlocked_at    timestamptz not null,
  primary key (profile_id, achievement_id)
);

-- Row-level security: every row belongs to the signed-in (anonymous or permanent) user.
alter table public.positions         enable row level security;
alter table public.profiles          enable row level security;
alter table public.draft_sessions    enable row level security;
alter table public.draft_rolls       enable row level security;
alter table public.draft_selections  enable row level security;
alter table public.campaigns         enable row level security;
alter table public.fixtures          enable row level security;
alter table public.match_results     enable row level security;
alter table public.user_achievements enable row level security;

create policy "positions read" on public.positions for select using (true);

create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());
create policy "own drafts" on public.draft_sessions
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "own rolls" on public.draft_rolls
  for all using (exists (select 1 from public.draft_sessions d where d.id = draft_id and d.profile_id = auth.uid()))
  with check (exists (select 1 from public.draft_sessions d where d.id = draft_id and d.profile_id = auth.uid()));
create policy "own selections" on public.draft_selections
  for all using (exists (select 1 from public.draft_sessions d where d.id = draft_id and d.profile_id = auth.uid()))
  with check (exists (select 1 from public.draft_sessions d where d.id = draft_id and d.profile_id = auth.uid()));
create policy "own campaigns" on public.campaigns
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "own fixtures" on public.fixtures
  for all using (exists (select 1 from public.campaigns c where c.id = campaign_id and c.profile_id = auth.uid()))
  with check (exists (select 1 from public.campaigns c where c.id = campaign_id and c.profile_id = auth.uid()));
create policy "own results" on public.match_results
  for all using (exists (select 1 from public.campaigns c where c.id = campaign_id and c.profile_id = auth.uid()))
  with check (exists (select 1 from public.campaigns c where c.id = campaign_id and c.profile_id = auth.uid()));
create policy "own achievements" on public.user_achievements
  for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
