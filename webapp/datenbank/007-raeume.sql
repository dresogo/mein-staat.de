-- Räume für Videogespräche. Den Link sieht nur, wer am Vorgang beteiligt ist, und nur, solange das Gespräch läuft.
create table raeume (
  raum text primary key, -- Nummer beim Videodienst
  vorgang text not null references vorgaenge,
  link text not null,
  bis timestamptz not null
);
create index on raeume (vorgang);
alter table raeume enable row level security;
create policy alle on raeume to tor using (true) with check (true);
create policy lesen on raeume for select to app using (bis > now() and exists (select from vorgaenge v where v.id = vorgang and v.daten->>'video' = 'laeuft'));
grant select (vorgang, link, bis) on raeume to app;
grant select, insert, delete on raeume to tor;

/** Räume, die niemand mehr braucht. Die Rolle „tor“ erfährt dabei nur deren Nummern. */
create function alte_raeume() returns setof text language sql stable security definer set search_path = pg_catalog, public as $$
  select raum from raeume r join vorgaenge v on v.id = r.vorgang where r.bis <= now() or v.daten->>'video' is distinct from 'laeuft' limit 20 $$;
revoke execute on function alte_raeume() from public;
grant execute on function alte_raeume() to tor;
