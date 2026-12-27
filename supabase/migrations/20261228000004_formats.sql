-- Draft XI — ODI, Test and T20 international drafts alongside the IPL, and named teams.
-- International teams have ids like 'odi-ind' and one all-time record per player, stored as season 0.

alter table public.seasons drop constraint seasons_year_check;
alter table public.seasons add constraint seasons_year_check check (year = 0 or year between 2008 and 2100);

alter table public.draft_sessions
  add column format text not null default 'ipl' check (format in ('ipl', 'odi', 'test', 't20')),
  add column name text check (char_length(name) between 1 and 24);

-- The selection must come from the team and season of its roll. An IPL XI may hold at most
-- four overseas players; an international XI at most three from one country.
create or replace function public.enforce_selection_rules() returns trigger
language plpgsql as $$
declare
  draft_format text;
  roll_team text;
  roll_season int;
  others int;
begin
  select format into draft_format from public.draft_sessions where id = new.draft_id;
  select team_id, season into roll_team, roll_season
    from public.draft_rolls where draft_id = new.draft_id and roll_index = new.roll_index;
  if roll_team is distinct from new.team_id or roll_season is distinct from new.season then
    raise exception 'Selection must come from the rolled team and season (% %)', roll_team, roll_season;
  end if;

  if draft_format = 'ipl' then
    if new.season = 0 then
      raise exception 'An IPL draft cannot use international teams';
    end if;
    select count(*) into others
      from public.draft_selections s
      join public.players p on p.id = s.player_id
     where s.draft_id = new.draft_id
       and p.overseas_status = 'overseas'
       and s.position_id <> new.position_id;
    if others >= 4 and exists (select 1 from public.players where id = new.player_id and overseas_status = 'overseas') then
      raise exception 'An XI may contain at most four overseas players';
    end if;
  else
    if new.team_id not like draft_format || '-%' then
      raise exception 'Team % does not belong to a % draft', new.team_id, draft_format;
    end if;
    select count(*) into others
      from public.draft_selections s
     where s.draft_id = new.draft_id
       and s.team_id = new.team_id
       and s.position_id <> new.position_id;
    if others >= 3 then
      raise exception 'An XI may contain at most three players from one country';
    end if;
  end if;
  return new;
end;
$$;
