// Videogespräche über OpenTalk. Der Server legt für jedes Gespräch einen eigenen Raum an und löscht ihn danach wieder.
// Der Raum entsteht erst, wenn das Amt jemanden hereinlässt. Vorher gibt es keinen Link, den jemand weitergeben könnte.
import type { Wer } from './anmeldung.ts';
import { als, type Datenbank } from './datenbank.ts';
import { Dienstfehler, hole } from './holen.ts';
import { kontext } from './vorgaenge.ts';

export interface VideoZugang {
  art: 'test' | 'echt';
  steuerung: string; // Adresse des OpenTalk-Controllers
  seite: string; // dort treffen sich die beiden im Browser
  token: string; // Adresse, an der sich das Dienstkonto anmeldet
  client: string; konto: string; passwort: string;
}
const DAUER = 3 * 36e5; // so lange gilt ein Link höchstens

export class Video {
  private z: VideoZugang; private db: Datenbank;
  private legtAn = new Map<string, Promise<void>>(); // beide Seiten öffnen das Gespräch oft im selben Augenblick
  constructor(z: VideoZugang, db: Datenbank) { this.z = z; this.db = db; }
  private url = (pfad: string): string => this.z.steuerung.replace(/\/$/, '') + pfad;

  private async kopf(): Promise<Record<string, string>> {
    const t = (await hole(this.z.token, { methode: 'POST', formular: { grant_type: 'password', scope: 'openid', client_id: this.z.client, username: this.z.konto, password: this.z.passwort } }))['access_token'];
    if (typeof t !== 'string' || !/^[\w.-]{10,8000}$/.test(t)) throw new Dienstfehler(0);
    await hole(this.url('/v1/auth/login'), { methode: 'POST', json: { id_token: t } });
    return { authorization: `Bearer ${t}` };
  }

  /** Der Link zum laufenden Gespräch, wenn dieser Mensch daran beteiligt ist. Fehlt der Raum noch, wird er jetzt angelegt. */
  async link(w: Wer, vorgang: string): Promise<string | undefined> {
    const frage = () => als(this.db.app, kontext(w), false, async (sql) => {
      const [v] = await sql`select from vorgaenge where id = ${vorgang} and daten->>'video' = 'laeuft'`;
      const [r] = await sql<{ link: string }[]>`select link from raeume where vorgang = ${vorgang} order by bis desc limit 1`;
      return { laeuft: !!v, link: r?.link };
    });
    const da = await frage();
    if (!da.laeuft || da.link) return da.link;
    let p = this.legtAn.get(vorgang);
    if (!p) { p = this.lege(vorgang).finally(() => this.legtAn.delete(vorgang)); p.catch(() => {}); this.legtAn.set(vorgang, p); }
    // Nach fünf Sekunden geht die Seite ohne Link hinaus. Der Raum entsteht im Hintergrund weiter, und der nächste Aufruf findet ihn.
    try { await Promise.race([p, new Promise((ok) => setTimeout(ok, 5_000).unref())]); } catch (f) { if (f instanceof Dienstfehler) return undefined; throw f; }
    return (await frage()).link;
  }
  private async lege(vorgang: string): Promise<void> {
    const kopf = await this.kopf();
    // OpenTalk erfährt weder Namen noch Anliegen noch Aktenzeichen.
    const raum = (await hole(this.url('/v1/rooms'), { methode: 'POST', kopf, json: { password: null, enable_sip: false, waiting_room: false } }))['id'];
    if (typeof raum !== 'string' || !/^[\w-]{8,64}$/.test(raum)) throw new Dienstfehler(0);
    const bis = new Date(Date.now() + DAUER);
    try {
      const code = (await hole(this.url(`/v1/rooms/${raum}/invites`), { methode: 'POST', kopf, json: { expiration: bis.toISOString() } }))['invite_code'];
      if (typeof code !== 'string' || !/^[\w-]{8,64}$/.test(code)) throw new Dienstfehler(0);
      await this.db.tor`insert into raeume values (${raum}, ${vorgang}, ${`${this.z.seite.replace(/\/$/, '')}/invite/${code}`}, ${bis})`;
    } catch (f) { await hole(this.url(`/v1/rooms/${raum}`), { methode: 'DELETE', kopf }).catch(() => {}); throw f; }
  }

  /** Löscht die Räume beendeter Gespräche. Läuft nach dem Auflegen und jede Minute, falls OpenTalk gerade nicht antwortet. */
  async raeumeAuf(): Promise<void> {
    const alte = await this.db.tor<{ raum: string }[]>`select alte_raeume() as raum`;
    if (!alte.length) return;
    const kopf = await this.kopf();
    for (const { raum } of alte) {
      await hole(this.url(`/v1/rooms/${raum}`), { methode: 'DELETE', kopf }).catch((f: unknown) => { if (!(f instanceof Dienstfehler) || f.status !== 404) throw f; });
      await this.db.tor`delete from raeume where raum = ${raum}`;
    }
  }
}
