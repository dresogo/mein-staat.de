// Zahlungen nach dem Standard XBezahldienste 1.2, den Bezahldienste der Verwaltung wie ePayBL anbieten. Kontodaten gibt der Mensch nur dort ein.
// Dass jemand vom Bezahldienst zurückkommt, beweist nichts. Bezahlt ist erst, was der Server dort selbst abgefragt hat.
import { randomUUID } from 'node:crypto';
import type { Sql } from 'postgres';
import { tu, type Auftrag } from '../beispiel/src/leistung.ts';
import { tagText } from '../beispiel/src/zuschuss.ts';
import type { Wer } from './anmeldung.ts';
import { als, type Datenbank } from './datenbank.ts';
import { Dienstfehler, hole } from './holen.ts';
import { kontext } from './vorgaenge.ts';

export interface ZahlungZugang { art: 'test' | 'echt'; adresse: string; absender: string; stelle: string; kopf: Record<string, string>; seiten: string[] }
type Stand = 'offen' | 'bezahlt' | 'gescheitert' | 'abgebrochen';
interface Zeile { id: string; vorgang: string; inhaber: string; betrag: number; anfrage: string; nummer: string | null; seite: string | null; stand: Stand; verbucht: boolean }
const STAND: Record<string, Stand> = { INITIAL: 'offen', PAYED: 'bezahlt', FAILED: 'gescheitert', CANCELED: 'abgebrochen' };
const objekt = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? x as Record<string, unknown> : {});

export class Zahlungen {
  private z: ZahlungZugang; private db: Datenbank; private alarm: (t: string) => void;
  private laeuft = new Map<string, Promise<void>>(); // dieselbe Zahlung wird nicht zweimal gleichzeitig abgefragt
  constructor(z: ZahlungZugang, db: Datenbank, alarm: (t: string) => void) { this.z = z; this.db = db; this.alarm = alarm; }
  private url(nummer?: string): string { return [this.z.adresse.replace(/\/$/, ''), 'paymenttransaction', ...[this.z.absender, this.z.stelle, ...(nummer ? [nummer] : [])].map(encodeURIComponent)].join('/'); }
  private kopf = (): Record<string, string> => ({ 'X-XBezahldienste-Version': '1.2.0', ...this.z.kopf });

  /** Liefert die Seite, auf der dieser Mensch bezahlt. Eine offene Zahlung wird fortgesetzt, damit niemand doppelt zahlt. */
  async beginne(w: Wer, vorgang: string, zurueck: string): Promise<string | undefined> {
    for (let n = 0; n < 2; n++) {
      await this.pruefe(vorgang, 0);
      const [a] = await als(this.db.app, kontext(w), false, (sql) => sql<{ daten: Auftrag; inhaber: string }[]>`select daten, inhaber from vorgaenge where id = ${vorgang} and art = 'an' and stand = 'zahlung' and inhaber = ${w.ich ?? ''}`);
      if (!a || a.daten.gebuehr <= 0) return undefined;
      const [offen] = await this.db.tor<Zeile[]>`select * from zahlungen where vorgang = ${vorgang} and stand in ('offen', 'bezahlt')`;
      if (offen?.seite) return offen.stand === 'offen' ? offen.seite : undefined;
      if (offen) throw new Dienstfehler(0); // gerade beginnt schon eine, etwa in einem zweiten Fenster
      const anfrage = randomUUID();
      const betrag = a.daten.gebuehr;
      // Erst merken, dann anfragen. So geht keine Zahlung verloren, wenn der Server dazwischen ausfällt.
      const neu = await this.db.tor<{ id: string }[]>`insert into zahlungen (vorgang, inhaber, betrag, anfrage) values (${vorgang}, ${a.inhaber}, ${betrag}, ${anfrage}) on conflict do nothing returning id`;
      if (!neu.length) continue;
      try {
        const nr = vorgang.toUpperCase();
        // Wer bezahlt und wofür genau, erfährt der Bezahldienst von hier nicht. Das Aktenzeichen reicht zum Zuordnen.
        const d = objekt((await hole(this.url(), { methode: 'POST', kopf: this.kopf(), json: {
          requestId: anfrage, requestTimestamp: new Date().toISOString(), currency: 'EUR', grossAmount: betrag / 100, purpose: `Gebuehr ${nr}`, redirectUrl: zurueck,
          items: [{ id: '1', reference: nr, description: 'Gebühr', taxRate: 0, quantity: 1, totalNetAmount: betrag / 100, totalTaxAmount: 0, singleNetAmount: betrag / 100, singleTaxAmount: 0 }],
        } }))['paymentInformation']);
        const [nummer, seite] = [d['transactionId'], d['transactionRedirectUrl']];
        if (typeof nummer !== 'string' || !/^[\w.-]{1,44}$/.test(nummer) || typeof seite !== 'string' || !URL.canParse(seite) || !this.z.seiten.includes(new URL(seite).origin)) throw new Dienstfehler(0);
        await this.db.tor`update zahlungen set nummer = ${nummer}, seite = ${seite}, geprueft = now() where id = ${neu[0]!.id}`;
        return seite;
      } catch (f) { await this.db.tor`update zahlungen set stand = 'gescheitert' where id = ${neu[0]!.id}`; throw f; }
    }
    throw new Dienstfehler(0);
  }

  /** Fragt zu einem Vorgang nach, wenn das nicht eben erst geschehen ist. */
  async pruefe(vorgang: string, seitSekunden = 4): Promise<void> {
    const zeilen = await this.db.tor<Zeile[]>`select * from zahlungen where vorgang = ${vorgang} and not verbucht and nummer is not null and stand in ('offen', 'bezahlt') and (geprueft is null or stand = 'bezahlt' or geprueft <= now() - ${seitSekunden} * interval '1 second')`;
    for (const x of zeilen) await this.eine(x);
  }
  /** Läuft jede Minute. Auch wer nach dem Bezahlen das Fenster schließt, bekommt so seinen Bescheid. Alte Zahlungen werden seltener abgefragt. */
  async alle(): Promise<void> {
    await this.db.tor`update zahlungen set stand = 'gescheitert' where stand = 'offen' and nummer is null and erstellt < now() - interval '5 minutes'`;
    const zeilen = await this.db.tor<Zeile[]>`select * from zahlungen where not verbucht and nummer is not null and stand in ('offen', 'bezahlt') and (geprueft is null or geprueft < now() - greatest(interval '50 seconds', least((now() - erstellt) / 20, interval '1 hour'))) order by geprueft nulls first limit 20`;
    for (const x of zeilen) await this.eine(x);
  }
  private eine(x: Zeile): Promise<void> {
    const da = this.laeuft.get(x.id);
    if (da) return da;
    const p = this.frage(x).catch((f: unknown) => { if (!(f instanceof Dienstfehler)) throw f; }).finally(() => this.laeuft.delete(x.id)); // ist der Dienst nicht erreichbar, fragt der nächste Lauf noch einmal
    this.laeuft.set(x.id, p);
    return p;
  }
  private async frage(x: Zeile): Promise<void> {
    if (x.stand === 'offen') {
      await this.db.tor`update zahlungen set geprueft = now() where id = ${x.id}`;
      const r = await hole(this.url(x.nummer!), { kopf: this.kopf() });
      const d = objekt(r['paymentInformation']); const bestellt = objekt(r['paymentRequest']);
      const stand = STAND[String(d['status'])];
      if (d['transactionId'] !== x.nummer || !stand) throw new Dienstfehler(0);
      if (stand === 'offen') return;
      // Die Antwort muss zu unserer Anfrage gehören, sonst bliebe eine vertauschte oder kleinere Zahlung unbemerkt.
      if (stand === 'bezahlt' && ((bestellt['requestId'] ?? x.anfrage) !== x.anfrage || Math.round(Number(bestellt['grossAmount'] ?? x.betrag / 100) * 100) !== x.betrag)) { this.alarm(`Die Zahlung zu ${x.vorgang} passt nicht zur Anfrage und wurde nicht verbucht.`); return; }
      await this.db.tor`update zahlungen set stand = ${stand} where id = ${x.id} and stand = 'offen'`;
      if (stand !== 'bezahlt') return;
      await this.db.tor`insert into protokoll (was, vorgang) values ('Zahlung bestätigt', ${x.vorgang})`;
    }
    // Der Vorgang geht mit denselben Regeln weiter wie nach jedem anderen Schritt.
    await als(this.db.app, { inhaber: [x.inhaber] }, true, async (sql) => {
      const [v] = await sql<{ daten: Auftrag }[]>`select daten from vorgaenge where id = ${x.vorgang} and stand = 'zahlung'`;
      if (!v) return;
      const n = tu(v.daten, 'buerger', x.inhaber, { art: 'zahlen' }, tagText(new Date()));
      await sql`update vorgaenge set stand = ${n.stand}, daten = ${sql.json(n as never)} where id = ${x.vorgang}`;
    });
    await this.db.tor`update zahlungen set verbucht = true where id = ${x.id}`;
  }
}
