-- Load historical reference data produced by scripts/data/build_dataset.py and build_international.py.
-- Run from the repository root with psql, e.g.:
--   psql "$SUPABASE_DB_URL" -f supabase/seed_reference_data.sql
-- (\copy reads the CSV files from the machine running psql.)

\copy public.teams (id, short_name, primary_color, secondary_color) from 'data/processed/seed/teams.csv' with (format csv, header true)
\copy public.seasons (year) from 'data/processed/seed/seasons.csv' with (format csv, header true)
\copy public.team_seasons (team_id, season, name, matches, wins, losses, no_result) from 'data/processed/seed/team_seasons.csv' with (format csv, header true)
\copy public.players (id, name, full_name, country, overseas_status, bowling_type, bowling_style, is_wicketkeeper, bowling_type_source, nationality_source) from 'data/processed/seed/players.csv' with (format csv, header true)
\copy public.matches (id, season, match_date, venue, city, stage, team1, team2, winner, result) from 'data/processed/seed/matches.csv' with (format csv, header true)
\copy public.player_seasons (player_id, team_id, season, matches) from 'data/processed/seed/player_seasons.csv' with (format csv, header true)
\copy public.player_season_stats from 'data/processed/seed/player_season_stats.csv' with (format csv, header true)
\copy public.player_match_stats from 'data/processed/seed/player_match_stats.csv' with (format csv, header true)

-- International teams and players. Many players are already there from the IPL, so load through a staging table.
insert into public.seasons (year) values (0) on conflict do nothing;
\copy public.teams (id, short_name, primary_color, secondary_color) from 'data/processed/seed/international_teams.csv' with (format csv, header true)
\copy public.team_seasons (team_id, season, name, matches, wins, losses, no_result) from 'data/processed/seed/international_team_seasons.csv' with (format csv, header true)
create temp table international_players (like public.players including defaults);
\copy international_players (id, name, full_name, country, overseas_status, bowling_type, bowling_style, is_wicketkeeper, bowling_type_source, nationality_source) from 'data/processed/seed/international_players.csv' with (format csv, header true)
insert into public.players select * from international_players on conflict (id) do nothing;
drop table international_players;
\copy public.player_seasons (player_id, team_id, season, matches) from 'data/processed/seed/international_player_seasons.csv' with (format csv, header true)

insert into public.player_roles (player_id, role, source, verified)
select id, 'wicketkeeper', 'cricsheet-stumpings-or-enrichment', true from public.players where is_wicketkeeper
on conflict do nothing;
insert into public.player_roles (player_id, role, source, verified)
select id, bowling_type, coalesce(bowling_type_source, 'unknown'), bowling_type_source = 'wikidata'
from public.players where bowling_type is not null
on conflict do nothing;
