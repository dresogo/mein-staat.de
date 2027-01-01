-- Zahlungen über den Bezahldienst. Ob bezahlt ist, schreibt nur die Rolle „tor“, nachdem der Server dort selbst nachgefragt hat.
create table zahlungen (
  id bigint generated always as identity primary key,
  vorgang text not null references vorgaenge,
  inhaber text not null references inhaber,
  betrag int not null check (betrag > 0), -- in Cent
  anfrage text not null unique, -- unsere Nummer
  nummer text unique, -- die des Bezahldienstes
  seite text, -- dort bezahlt der Mensch
  stand text not null default 'offen' check (stand in ('offen', 'bezahlt', 'gescheitert', 'abgebrochen')),
  verbucht boolean not null default false, -- ob der Vorgang danach weiterging
  erstellt timestamptz not null default now(),
  geprueft timestamptz
);
create unique index zahlungen_eine on zahlungen (vorgang) where stand in ('offen', 'bezahlt'); -- niemand bezahlt zweimal
create index on zahlungen (geprueft) where not verbucht;
alter table zahlungen enable row level security;
create policy alle on zahlungen to tor using (true) with check (true);
create policy lesen on zahlungen for select to app using (exists (select from vorgaenge v where v.id = vorgang));
grant select (vorgang, stand, erstellt, id) on zahlungen to app;
grant select on zahlungen to tor;
grant insert (vorgang, inhaber, betrag, anfrage) on zahlungen to tor;
grant update (nummer, seite, stand, verbucht, geprueft) on zahlungen to tor;

/** Ohne bestätigte Zahlung in voller Höhe geht ein Antrag nicht weiter, auch wenn im Code eine Prüfung fehlt. */
create function nur_bezahlt() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not exists (select from zahlungen where vorgang = new.id and stand = 'bezahlt' and betrag >= (old.daten->>'gebuehr')::int) then raise exception 'nicht bezahlt'; end if;
  return new;
end $$;
create trigger nur_bezahlt before update of stand on vorgaenge for each row when (old.art = 'an' and old.stand = 'zahlung' and new.stand <> 'zahlung') execute function nur_bezahlt();
/** Und die Gebühr steht fest, sobald sie verlangt wird. */
create function gebuehr_fest() returns trigger language plpgsql as $$ begin raise exception 'nicht erlaubt'; end $$;
create trigger gebuehr_fest before update of daten on vorgaenge for each row when (old.art = 'an' and old.daten->'gebuehr' is distinct from new.daten->'gebuehr') execute function gebuehr_fest();
