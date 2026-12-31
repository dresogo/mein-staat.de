-- Läuft einmal als Rolle „besitzer“. Der Server selbst meldet sich nur als „tor“ (Anmeldung) und „app“ (Vorgänge) an.
-- Wer etwas sehen darf, prüft zuerst der Server und danach noch einmal die Datenbank über die Regeln (policy) unten.
-- So bleibt ein fremder Vorgang auch dann gesperrt, wenn im Code eine Bedingung fehlt.

revoke all on schema public from public;
grant usage on schema public to tor, app;
alter default privileges revoke execute on functions from public;

/* ---------- Personen und Konten ---------- */
create table inhaber (
  id text primary key check (id ~ '^[pv][0-9]+$'), -- p: Person, v: Verein
  name text not null check (length(name) between 1 and 120),
  geboren text,
  anschrift text
);
create table konten (
  id int generated always as identity primary key,
  kennung text not null unique check (kennung ~ '^[a-z0-9.-]{2,60}$'),
  name text not null,
  inhaber text references inhaber,  -- bei Bürgern
  rolle text,                       -- bei Beschäftigten
  passwort text not null check (passwort like 'scrypt$%'),
  totp bytea,
  totp_zuletzt bigint not null default 0, -- jeder Code gilt nur einmal
  angemeldet timestamptz,
  davor timestamptz,
  fehler int not null default 0,
  fehler_davor int not null default 0,
  check ((inhaber is null) <> (rolle is null)),
  check (rolle is null or totp is not null) -- kein Amt ohne zweiten Faktor
);
create table vertretungen (
  konto int not null references konten on delete cascade,
  verein text not null references inhaber check (verein like 'v%'),
  primary key (konto, verein)
);
create table sitzungen (
  hash bytea primary key, -- nur die Prüfsumme, der Schlüssel selbst liegt allein im Browser
  konto int not null references konten on delete cascade,
  stufe smallint not null check (stufe in (1, 2)), -- 1: es fehlt noch der Code
  erstellt timestamptz not null default now(),
  zuletzt timestamptz not null default now(),
  nachweis text[] not null default '{}'
);
create table versuche (schluessel bytea primary key, anzahl int not null, seit timestamptz not null default now());

/** Wer hat wann was getan oder gelesen. Ohne Inhalte, und die Server-Rollen können nur anfügen. */
create table protokoll (
  nr bigint generated always as identity primary key,
  am timestamptz not null default now(),
  konto int,
  was text not null check (length(was) <= 40),
  vorgang text check (length(vorgang) <= 40)
);

/* ---------- Für wen gerade gefragt wird ---------- */
create function wer() returns text[] language sql stable as $$ select string_to_array(nullif(current_setting('app.inhaber', true), ''), ',') $$;
create function rolle() returns text language sql stable as $$ select nullif(current_setting('app.rolle', true), '') $$;

/* ---------- Vorgänge ---------- */
create table vorgaenge (
  id text primary key check (id ~ '^(fr|vf|mm|an)-[0-9]{3,12}$'),
  art text generated always as (left(id, 2)) stored,
  inhaber text not null references inhaber,
  amt text not null,
  stand text not null,
  erstellt timestamptz not null default now(),
  daten jsonb not null
);
create index on vorgaenge (inhaber);
create index on vorgaenge (amt);
create sequence nr_fr; create sequence nr_vf; create sequence nr_mm; create sequence nr_an; create sequence nr_fs; create sequence nr_bf;

create function sieht(v_inhaber text, v_amt text, v_stand text) returns boolean language sql stable as $$
  select case when rolle() is null then coalesce(v_inhaber = any(wer()), false)
    when rolle() = 'leitung' then v_amt = 'foerderung'
    when rolle() = 'kasse' then v_amt = 'foerderung' and v_stand in ('bewilligt', 'ausgezahlt', 'nachweis', 'abgeschlossen')
    else v_amt = rolle() end $$;
alter table vorgaenge enable row level security;
create policy lesen on vorgaenge for select to app using (sieht(inhaber, amt, stand));
create policy anlegen on vorgaenge for insert to app with check (rolle() is null and inhaber = any(wer()));
create policy aendern on vorgaenge for update to app using (sieht(inhaber, amt, stand)) with check (sieht(inhaber, amt, stand));

-- Namen bekommt ein Amt nur zu Vorgängen, die es ohnehin sieht. Fachämter arbeiten ohne Namen.
alter table inhaber enable row level security;
create policy anmeldung on inhaber for select to tor using (true);
create policy lesen on inhaber for select to app using (id = any(wer())
  or (rolle() is not null and rolle() not in ('tiefbau', 'bauhof', 'gruen', 'stadtwerke') and exists (select from vorgaenge v where v.inhaber = inhaber.id)));

/** Gibt eine Meldung an ein anderes Fachamt. Danach sieht das eigene Amt sie nicht mehr, deshalb geht es nicht mit einem einfachen Update. */
create function weitergeben(v_id text, v_amt text, v_daten jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if rolle() is null or v_amt not in ('tiefbau', 'bauhof', 'gruen', 'stadtwerke') then raise exception 'nicht erlaubt'; end if;
  update vorgaenge set amt = v_amt, daten = v_daten where id = v_id and art = 'mm' and amt = rolle();
  if not found then raise exception 'nicht erlaubt'; end if;
end $$;

create table mitgemeldet (mangel text not null references vorgaenge, inhaber text not null references inhaber, primary key (mangel, inhaber));
alter table mitgemeldet enable row level security;
create policy eigene on mitgemeldet to app using (rolle() is null and inhaber = any(wer())) with check (rolle() is null and inhaber = any(wer()));
create policy amt on mitgemeldet to app using (rolle() is not null and exists (select from vorgaenge v where v.id = mangel)) with check (rolle() is not null and exists (select from vorgaenge v where v.id = mangel));

-- Was alle sehen dürfen. Namen und nicht geprüfte Texte kommen darin nicht vor.
create view maengel_oeffentlich with (security_barrier) as
  select v.id, v.daten->>'art' as art, v.stand, v.daten->>'stelle' as stelle, v.daten->'frei' as frei,
    v.daten->'verlauf'->0->>'am' as von, v.daten->'verlauf'->-1->>'am' as zuletzt,
    (select count(*)::int from mitgemeldet m where m.mangel = v.id) as mit
  from vorgaenge v where v.art = 'mm' and v.daten ? 'frei' and v.stand <> 'doppelt';
create view mitgemeldet_zahl with (security_barrier) as select mangel, count(*)::int as zahl from mitgemeldet group by mangel;
create view belegte_zeiten with (security_barrier) as
  select z as zeit from vorgaenge, jsonb_array_elements_text(daten->'angebot') z where art = 'fr'
  union select daten->>'termin' from vorgaenge where art = 'fr' and daten ? 'termin';
create view foerdertopf with (security_barrier) as
  select stand, (daten->>'betrag')::bigint::float8 as betrag, coalesce((daten->'vorschlag'->>'betrag')::bigint, 0)::float8 as bewilligt, coalesce((daten->>'rueckzahlung')::bigint, 0)::float8 as rueckzahlung
  from vorgaenge where art = 'vf' and rolle() in ('foerderung', 'leitung', 'kasse');

/* ---------- Fundbüro ---------- */
create table funde (id text primary key check (id ~ '^fs-[0-9]{3,12}$'), daten jsonb not null);
alter table funde enable row level security;
create policy fundbuero on funde to app using (rolle() = 'buero') with check (rolle() = 'buero');
create view fundsachen with (security_barrier) as -- ohne das Merkmal, an dem das Amt den Eigentümer erkennt
  select id, daten->>'was' as was, daten->>'am' as am, daten->>'ort' as ort from funde where daten->>'stand' = 'da';

/* ---------- Befragungen: wer teilnahm und was gewählt wurde, liegt getrennt ---------- */
create table befragungen (id text primary key check (id ~ '^bf-[0-9]{3,12}$'), ebene text not null, daten jsonb not null);
alter table befragungen enable row level security;
create policy lesen on befragungen for select to app using (true);
create policy starten on befragungen for insert to app with check (rolle() = 'beteiligung' and ebene = 'stadt');
create policy beenden on befragungen for update to app using (rolle() = 'beteiligung' and ebene = 'stadt') with check (rolle() = 'beteiligung' and ebene = 'stadt');
create table teilnahme (befragung text not null references befragungen, inhaber text not null references inhaber check (inhaber like 'p%'), primary key (befragung, inhaber));
alter table teilnahme enable row level security;
create policy eigene on teilnahme for select to app using (inhaber = any(wer()));
create table urne (befragung text not null references befragungen, nr int not null, anzahl int not null default 0, primary key (befragung, nr));

create function heute() returns text language sql stable as $$ select to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD') $$;
create function beendet(daten jsonb) returns boolean language sql stable as $$ select daten->>'stand' = 'beendet' or daten->>'bis' < heute() $$;
create function stimme_abgeben(v_befragung text, v_nr int) returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare ich text := (select x from unnest(wer()) x where x like 'p%');
begin
  if rolle() is not null or ich is null or not exists (select from befragungen where id = v_befragung and not beendet(daten) and daten->>'von' <= heute()) then raise exception 'nicht erlaubt'; end if;
  insert into teilnahme values (v_befragung, ich); -- der Schlüssel verhindert eine zweite Stimme
  update urne set anzahl = anzahl + 1 where befragung = v_befragung and nr = v_nr;
  if not found then raise exception 'nicht erlaubt'; end if;
end $$;
/** Legt die leere Urne zu einer neuen Befragung an. Eine vorhandene lässt sich so nicht leeren. */
create function urne_aufstellen(v_befragung text) returns void language sql security definer set search_path = pg_catalog, public as $$
  insert into urne select b.id, n - 1 from befragungen b, generate_series(1, jsonb_array_length(b.daten->'optionen')) n where b.id = v_befragung and rolle() = 'beteiligung' $$;
-- Vor dem Ende gibt es keine Zwischenstände, bei weniger als zehn Stimmen keine Aufteilung. Dann steht die Summe in der ersten Zeile.
create view auszaehlung with (security_barrier) as
  select befragung, nr, case when fertig and gesamt >= 10 then anzahl when nr = 0 and (fertig or rolle() = 'beteiligung') then gesamt else 0 end as anzahl
  from (select u.*, beendet(b.daten) as fertig, sum(u.anzahl) over (partition by u.befragung)::int as gesamt from urne u join befragungen b on b.id = u.befragung) x;

/* ---------- Auskunftsseiten, Suchwörter, Terminzeiten ---------- */
create table seiten (id text primary key check (length(id) <= 60), daten jsonb not null);
create table suchwoerter (wort text primary key check (length(wort) <= 40), anzahl int not null);
create table plattform (name text primary key, daten jsonb not null);
alter table seiten enable row level security; alter table suchwoerter enable row level security; alter table plattform enable row level security;
create policy lesen on seiten for select to app using (true);
create policy pflegen on seiten to app using (rolle() = 'betreuung') with check (rolle() = 'betreuung');
create policy pflegen on suchwoerter for select to app using (rolle() = 'betreuung');
create policy lesen on plattform for select to app using (true);
create policy pflegen on plattform for update to app using (rolle() = 'betreuung') with check (rolle() = 'betreuung');
/** Zählt nur das Wort, nicht wer gesucht hat. */
create function suchwort(v_wort text) returns void language sql security definer set search_path = pg_catalog, public as $$
  insert into suchwoerter select v_wort, 1 where (select count(*) from suchwoerter) < 200 or exists (select from suchwoerter where wort = v_wort)
  on conflict (wort) do update set anzahl = suchwoerter.anzahl + 1 $$;

create table vorlieben (inhaber text primary key references inhaber, ausgeblendet text[] not null default '{}');
alter table vorlieben enable row level security;
create policy eigene on vorlieben to app using (rolle() is null and inhaber = any(wer())) with check (rolle() is null and inhaber = any(wer()));

/* ---------- Rechte der beiden Server-Rollen. Was hier fehlt, ist verboten. ---------- */
grant select on konten, vertretungen, inhaber to tor;
grant update (totp_zuletzt, angemeldet, davor, fehler, fehler_davor) on konten to tor;
grant select, insert, update, delete on sitzungen, versuche to tor;
grant insert on protokoll to tor, app;

grant select, insert on vorgaenge to app;
grant update (stand, daten) on vorgaenge to app;
grant select on inhaber, maengel_oeffentlich, mitgemeldet_zahl, belegte_zeiten, foerdertopf, fundsachen, auszaehlung, teilnahme, suchwoerter to app;
grant select, insert, delete on mitgemeldet to app;
grant select, insert, update on funde, befragungen, seiten, vorlieben to app;
grant select, update on plattform to app;
grant usage on sequence nr_fr, nr_vf, nr_mm, nr_an, nr_fs, nr_bf to app;
grant execute on function wer(), rolle(), sieht(text, text, text), heute(), beendet(jsonb), weitergeben(text, text, jsonb), stimme_abgeben(text, int), urne_aufstellen(text), suchwort(text) to app;
