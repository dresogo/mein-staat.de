-- Der Wächter schreibt das Protokoll laufend in Dateien außerhalb der Datenbank (webapp/protokoll.ts). Er darf nur lesen und nur diese eine Tabelle.
grant usage on schema public to waechter;
grant select on protokoll to waechter;
