-- Bekannte Geräte und Passwort ändern.

/** Ein Browser, in dem sich ein Konto angemeldet hat. Das erste Gerät gilt als eigenes, jedes weitere erst nach einem Ja auf einem eigenen. */
create table geraete (
  id int generated always as identity primary key,
  konto int not null references konten on delete cascade,
  hash bytea not null, -- nur die Prüfsumme, der Wert selbst liegt allein im Browser
  name text not null check (length(name) <= 60),
  eigenes boolean not null,
  erstellt timestamptz not null default now(),
  zuletzt timestamptz not null default now(),
  unique (konto, hash)
);
alter table sitzungen add column geraet int references geraete on delete cascade; -- wird ein Gerät entfernt, enden seine Sitzungen
create index on sitzungen (geraet);
grant select, insert, delete on geraete to tor;
grant update (name, eigenes, zuletzt) on geraete to tor;

/** Der Server darf kein Passwort frei überschreiben, nur das des Kontos, dem eine offene Sitzung gehört. Alle Sitzungen enden dabei. */
create function passwort_setzen(v_sitzung bytea, v_neu text) returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare k int := (select konto from sitzungen where hash = v_sitzung and stufe = 2);
begin
  if k is null then raise exception 'nicht erlaubt'; end if;
  update konten set passwort = v_neu where id = k;
  delete from sitzungen where konto = k;
  insert into protokoll (konto, was) values (k, 'Passwort geändert');
end $$;
grant execute on function passwort_setzen(bytea, text) to tor;
