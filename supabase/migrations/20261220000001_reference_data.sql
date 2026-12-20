-- Draft XI — historical reference data (read-only for clients).
-- Populated from data/processed/seed/*.csv produced by scripts/data/build_dataset.py.

create table public.teams (
  id              text primary key,
  short_name      text not null,
  primary_color   text not null,
  secondary_color text not null
);

create table public.seasons (
  year int primary key check (year between 2008 and 2100)
);

create table public.team_seasons (
  team_id   text not null references public.teams (id),
  season    int  not null references public.seasons (year),
  name      text not null,
  matches   int  not null check (matches >= 0),
  wins      int  not null check (wins >= 0),
  losses    int  not null check (losses >= 0),
  no_result int  not null check (no_result >= 0),
  primary key (team_id, season)
);

create table public.players (
  id                  text primary key,            -- Cricsheet register identifier
  name                text not null,
  full_name           text,
  country             text,
  overseas_status     text not null check (overseas_status in ('overseas', 'domestic', 'uncapped')),
  bowling_type        text check (bowling_type in ('pace', 'spin')),
  bowling_style       text,
  is_wicketkeeper     boolean not null default false,
  bowling_type_source text,
  nationality_source  text
);

-- Role facts with provenance (one row per derived or curated role).
create table public.player_roles (
  player_id text not null references public.players (id),
  role      text not null check (role in ('wicketkeeper', 'pace', 'spin')),
  source    text not null,
  verified  boolean not null default false,
  primary key (player_id, role)
);

create table public.matches (
  id         text primary key,                     -- Cricsheet match id
  season     int  not null references public.seasons (year),
  match_date date not null,
  venue      text,
  city       text,
  stage      text,
  team1      text not null references public.teams (id),
  team2      text not null references public.teams (id),
  winner     text references public.teams (id),
  result     text,
  foreign key (team1, season) references public.team_seasons (team_id, season),
  foreign key (team2, season) references public.team_seasons (team_id, season)
);

-- A player's actual franchise in a season. Exists only if they played at least one match.
create table public.player_seasons (
  player_id text not null references public.players (id),
  team_id   text not null,
  season    int  not null,
  matches   int  not null check (matches >= 1),
  primary key (player_id, team_id, season),
  foreign key (team_id, season) references public.team_seasons (team_id, season)
);

create table public.player_season_stats (
  player_id           text not null,
  team_id             text not null,
  season              int  not null,
  innings             int  not null,
  runs                int  not null,
  balls_faced         int  not null,
  not_outs            int  not null,
  batting_average     numeric,
  strike_rate         numeric,
  highest_score       int,
  fours               int  not null,
  sixes               int  not null,
  hundreds            int  not null,
  fifties             int  not null,
  balls_bowled        int  not null,
  runs_conceded       int  not null,
  wickets             int  not null,
  bowling_average     numeric,
  economy             numeric,
  bowling_strike_rate numeric,
  best_bowling        text,
  maidens             int  not null,
  catches             int  not null,
  stumpings           int  not null,
  primary key (player_id, team_id, season),
  foreign key (player_id, team_id, season) references public.player_seasons (player_id, team_id, season)
);

create table public.player_match_stats (
  match_id         text not null references public.matches (id),
  player_id        text not null references public.players (id),
  team_id          text not null,
  season           int  not null,
  batted           boolean not null,
  batting_position int,
  runs             int not null,
  balls_faced      int not null,
  fours            int not null,
  sixes            int not null,
  dismissed        boolean not null,
  dismissal_kind   text,
  balls_bowled     int not null,
  runs_conceded    int not null,
  wickets          int not null,
  maidens          int not null,
  catches          int not null,
  stumpings        int not null,
  run_outs         int not null,
  primary key (match_id, player_id),
  foreign key (player_id, team_id, season) references public.player_seasons (player_id, team_id, season)
);

create index player_match_stats_player_idx on public.player_match_stats (player_id);

-- Read-only access for every client.
alter table public.teams               enable row level security;
alter table public.seasons             enable row level security;
alter table public.team_seasons        enable row level security;
alter table public.players             enable row level security;
alter table public.player_roles        enable row level security;
alter table public.matches             enable row level security;
alter table public.player_seasons      enable row level security;
alter table public.player_season_stats enable row level security;
alter table public.player_match_stats  enable row level security;

create policy "reference read" on public.teams               for select using (true);
create policy "reference read" on public.seasons             for select using (true);
create policy "reference read" on public.team_seasons        for select using (true);
create policy "reference read" on public.players             for select using (true);
create policy "reference read" on public.player_roles        for select using (true);
create policy "reference read" on public.matches             for select using (true);
create policy "reference read" on public.player_seasons      for select using (true);
create policy "reference read" on public.player_season_stats for select using (true);
create policy "reference read" on public.player_match_stats  for select using (true);
