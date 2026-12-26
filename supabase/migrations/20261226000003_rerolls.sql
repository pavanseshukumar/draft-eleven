-- Draft XI — two rerolls per draft.
-- A reroll marks the pending roll 'rerolled' and adds a new one, so a draft can now hold
-- up to 25 rolls that count plus 2 that were swapped away.

alter table public.draft_rolls drop constraint draft_rolls_roll_index_check;
alter table public.draft_rolls add constraint draft_rolls_roll_index_check
  check (roll_index >= 0 and roll_index < 27);

alter table public.draft_rolls drop constraint draft_rolls_resolution_check;
alter table public.draft_rolls add constraint draft_rolls_resolution_check
  check (resolution in ('pending', 'selected', 'skipped', 'rerolled'));

create function public.enforce_roll_limits() returns trigger
language plpgsql as $$
declare
  same_kind int;
begin
  -- Other rolls of this draft on the same side of the split: rerolled, or counted.
  select count(*) into same_kind
    from public.draft_rolls r
   where r.draft_id = new.draft_id
     and r.roll_index <> new.roll_index
     and (r.resolution = 'rerolled') = (new.resolution = 'rerolled');
  if new.resolution = 'rerolled' and same_kind >= 2 then
    raise exception 'A draft allows at most two rerolls';
  end if;
  if new.resolution <> 'rerolled' and same_kind >= 25 then
    raise exception 'A draft allows at most 25 rolls';
  end if;
  return new;
end;
$$;

create trigger draft_rolls_limits
  before insert or update on public.draft_rolls
  for each row execute function public.enforce_roll_limits();
