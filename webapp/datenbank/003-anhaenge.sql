-- Dateien an Vorgängen. Sie liegen in der Datenbank, damit dieselben Regeln gelten wie für den Vorgang und die Sicherung alles enthält.

create function konto() returns int language sql stable as $$ select nullif(current_setting('app.konto', true), '')::int $$;
create table anhaenge (
  id bigint generated always as identity primary key,
  konto int not null references konten on delete cascade, -- wer hochgeladen hat
  inhaber text references inhaber, -- für wen, bei Ämtern leer
  vorgang text references vorgaenge, -- leer, solange das Formular noch nicht abgeschickt ist
  platz text not null check (length(platz) <= 40), -- an welchem Formular
  art text not null check (length(art) <= 80), -- welche Unterlage, leer bei Nachrichten
  name text not null check (length(name) between 1 and 120),
  typ text not null check (typ in ('application/pdf', 'image/jpeg', 'image/png')),
  groesse int not null check (groesse between 1 and 10485760),
  geprueft boolean not null, -- ob ein Virenscanner die Datei gesehen hat
  erstellt timestamptz not null default now(),
  inhalt bytea not null check (length(inhalt) = groesse)
);
alter table anhaenge alter column inhalt set storage external; -- ist schon gepackt
create index on anhaenge (vorgang); create index on anhaenge (konto) where vorgang is null;

alter table anhaenge enable row level security;
create policy offene on anhaenge for select to app using (vorgang is null and konto = konto());
-- Wer den Vorgang sieht, sieht auch seine Dateien. Nur die Kämmerei nicht, sie braucht zum Auszahlen keine Unterlagen.
create policy lesen on anhaenge for select to app using (vorgang is not null and rolle() is distinct from 'kasse' and exists (select from vorgaenge v where v.id = vorgang));
create policy anlegen on anhaenge for insert to app with check (vorgang is null and konto = konto() and (inhaber is null and rolle() is not null or rolle() is null and inhaber = any(wer())));
create policy abschicken on anhaenge for update to app using (vorgang is null and konto = konto()) with check (vorgang is not null and exists (select from vorgaenge v where v.id = vorgang));
create policy entfernen on anhaenge for delete to app using (vorgang is null and konto = konto());
grant select, insert, delete on anhaenge to app;
grant update (vorgang, name) on anhaenge to app;
grant execute on function konto() to app;

/** Dateien, die niemand abgeschickt hat, verschwinden nach einem Tag. */
create function anhaenge_aufraeumen() returns void language sql security definer set search_path = pg_catalog, public as $$
  delete from anhaenge where vorgang is null and erstellt < now() - interval '1 day' $$;
grant execute on function anhaenge_aufraeumen() to tor;
/** Platz, den alle Dateien zusammen belegen, in Byte. */
create function anhaenge_groesse() returns float8 language sql security definer set search_path = pg_catalog, public as $$ select pg_total_relation_size('anhaenge')::float8 $$;
grant execute on function anhaenge_groesse() to app;
