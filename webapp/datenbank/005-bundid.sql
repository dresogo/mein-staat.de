-- Anmeldung mit der BundID. Gespeichert wird nur die Prüfsumme des Kennzeichens, das sie dieser Webapp für eine Person schickt.
create table bundid_konten (
  hash bytea primary key,
  konto int not null unique references konten on delete cascade,
  seit timestamptz not null default now()
);
grant select on bundid_konten to tor;

-- Wer sein Konto mit der BundID angelegt hat, hat kein Passwort. Die Verwaltung braucht immer eines.
alter table konten alter column passwort drop not null;
alter table konten add check (passwort is not null or rolle is null);

/** Verbindet das Konto, dem eine offene Sitzung gehört. Ob es dieselbe Person ist, prüft vorher der Server. */
create function bundid_verbinden(v_sitzung bytea, v_hash bytea) returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare k int := (select s.konto from sitzungen s join konten on konten.id = s.konto where s.hash = v_sitzung and s.stufe = 2 and konten.rolle is null);
begin
  if k is null then raise exception 'nicht erlaubt'; end if;
  insert into bundid_konten values (v_hash, k);
  insert into protokoll (konto, was) values (k, 'BundID verbunden');
end $$;
/** Legt für eine noch unbekannte Person ein Bürgerkonto an. Ein Konto der Verwaltung entsteht so nie. */
create function bundid_anlegen(v_hash bytea, v_name text, v_geboren text, v_anschrift text) returns int language plpgsql security definer set search_path = pg_catalog, public as $$
declare k int; wer text;
begin
  perform pg_advisory_xact_lock(2);
  select 'p' || coalesce(max(substr(id, 2)::bigint), 0) + 1 into wer from inhaber where id like 'p%';
  insert into inhaber (id, name, geboren, anschrift) values (wer, v_name, v_geboren, v_anschrift);
  insert into konten (kennung, name, inhaber) values ('bundid-' || replace(gen_random_uuid()::text, '-', ''), v_name, wer) returning id into k;
  insert into bundid_konten values (v_hash, k);
  insert into protokoll (konto, was) values (k, 'Konto mit BundID angelegt');
  return k;
end $$;
grant execute on function bundid_verbinden(bytea, bytea), bundid_anlegen(bytea, text, text, text) to tor;
