// Ablauf der Bewerbung: E-Mail-Adresse, Code, dann Name und Begründung.
// Nichts landet in einer Datei oder Datenbank. Offene Vorgänge liegen nur im
// Arbeitsspeicher, die fertige Bewerbung geht als E-Mail an das Postfach.
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export type Nachricht = { an: string; antwortAn?: string; betreff: string; text: string };
export type Post = (n: Nachricht) => Promise<void>;
export type Fehler = Record<string, string>;
export type Ansicht =
  | { schritt: 'adresse'; adresse?: string; fehler?: Fehler }
  | { schritt: 'code'; id: string; adresse: string; fehler?: Fehler }
  | { schritt: 'angaben'; id: string; name?: string; text?: string; fehler?: Fehler }
  | { schritt: 'fertig' };

const MINUTE = 60_000;
const STUNDE = 60 * MINUTE;
const TAG = 24 * STUNDE;
export const GRENZEN = { codeGueltig: 15 * MINUTE, angabenGueltig: 2 * 60 * MINUTE, versuche: 5, proAdresse: 3, proAnschluss: 10, proStunde: 30, gesamt: 100, name: 100, text: 4000 };

type Vorgang = { adresse: string; code: string; versuche: number; bestaetigt: boolean; bis: number };

// Auch ohne unsichtbare Zeichen (Cf), sonst sieht eine Adresse aus wie eine andere.
const ADRESSE = /^[^\s@<>(),;:"\\[\]\p{Cc}\p{Cf}]{1,64}@(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+[\p{L}\d-]{2,}$/u;
// Viele Anbieter stellen name+irgendwas@ und name@ demselben Postfach zu.
// Bei Gmail zählen außerdem Punkte nicht: k.im@ und kim@ sind dasselbe Postfach.
const postfachVon = (adresse: string): string => {
  const [vorn = '', domain = ''] = adresse.normalize('NFKC').toLowerCase().replace(/\+[^@]*@/, '@').split('@');
  return /^(gmail|googlemail)\.com$/.test(domain) ? `${vorn.replaceAll('.', '')}@gmail.com` : `${vorn}@${domain}`;
};
export const gueltigeAdresse = (a: string): boolean => a.length <= 254 && ADRESSE.test(a);
// Ohne Steuerzeichen und ohne Zeichen, die die Leserichtung umdrehen und so etwas vortäuschen.
export const saubererText = (t: string): string => t.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]|[\u202A-\u202E\u2066-\u2069]/gu, '').trim();
// Fremder Text steht in der E-Mail immer hinter „> “ und unter einer Warnung. Sonst könnte jemand unsere
// eigenen Zeilen nachmachen, zum Beispiel „mit Code bestätigt“, oder sich als Hoster ausgeben.
export const fremderText = (t: string): string => `Achtung, dieser Text kommt von außen. Keine Links öffnen, keine Zugangsdaten eingeben, auch wenn er von Hetzner, GitHub oder einer Behörde zu kommen scheint.\n\n${t.split('\n').map((z) => `> ${z}`).join('\n')}`;
const ZU_ALT = 'Die Zeit ist abgelaufen. Bitte fordern Sie einen neuen Code an.';

export class Bewerbungen {
  #vorgaenge = new Map<string, Vorgang>();
  #versendet: { adresse: string; anschluss: string; um: number }[] = [];
  #post: Post;
  #postfach: string;
  #name: string;
  #jetzt: () => number;

  constructor(o: { post: Post; postfach: string; name: string; jetzt?: () => number }) {
    this.#post = o.post; this.#postfach = o.postfach; this.#name = o.name; this.#jetzt = o.jetzt ?? Date.now;
  }

  aufraeumen(): void {
    const t = this.#jetzt();
    for (const [id, v] of this.#vorgaenge) if (v.bis <= t) this.#vorgaenge.delete(id);
    this.#versendet = this.#versendet.filter((s) => s.um > t - TAG);
  }

  async bearbeiten(feld: (name: string) => string, anschluss: string): Promise<Ansicht> {
    this.aufraeumen();
    switch (feld('schritt')) {
      case 'code': return this.#pruefen(feld('id'), feld('code'));
      case 'angaben': return this.#absenden(feld('id'), feld('name'), feld('text'));
      default: return this.#anfordern(feld('adresse').trim(), anschluss);
    }
  }

  async #anfordern(adresse: string, anschluss: string): Promise<Ansicht> {
    const nein = (grund: string): Ansicht => ({ schritt: 'adresse', adresse, fehler: { adresse: grund } });
    if (!gueltigeAdresse(adresse)) return nein('Geben Sie eine vollständige E-Mail-Adresse ein, zum Beispiel name@beispiel.de.');
    const klein = postfachVon(adresse);
    if (this.#versendet.length >= GRENZEN.gesamt) return nein('Heute sind keine Bewerbungen mehr möglich. Bitte versuchen Sie es morgen wieder.');
    // Sonst könnte ein kurzer Ansturm das Formular für einen ganzen Tag sperren.
    if (this.#versendet.filter((s) => s.um > this.#jetzt() - STUNDE).length >= GRENZEN.proStunde) return nein('Gerade bewerben sich sehr viele. Bitte versuchen Sie es in einer Stunde wieder.');
    if (this.#versendet.filter((s) => s.adresse === klein).length >= GRENZEN.proAdresse
      || this.#versendet.filter((s) => s.anschluss === anschluss).length >= GRENZEN.proAnschluss) {
      return nein('Es wurden schon mehrere Codes angefordert. Bitte versuchen Sie es morgen wieder.');
    }
    // Vor dem Versand zählen, damit viele gleichzeitige Anfragen die Grenze nicht umgehen.
    this.#versendet.push({ adresse: klein, anschluss, um: this.#jetzt() });
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    try {
      await this.#post({
        an: adresse, betreff: `Ihr Code für ${this.#name}`,
        text: `Ihr Code lautet: ${code}\n\nGeben Sie ihn auf der Webseite ein, um mit Ihrer Bewerbung zur Mitarbeit bei ${this.#name} weiterzumachen. Er gilt 15 Minuten.\n\nSie haben keinen Code angefordert? Dann hat jemand Ihre Adresse eingetragen. Sie müssen nichts tun.\n\n${this.#name} ist ein privates Hobbyprojekt, kein Angebot einer Behörde.`,
      });
    } catch (e) {
      melde(e);
      return nein('Der Code konnte nicht verschickt werden. Bitte versuchen Sie es später noch einmal.');
    }
    const id = randomBytes(24).toString('base64url');
    this.#vorgaenge.set(id, { adresse, code, versuche: 0, bestaetigt: false, bis: this.#jetzt() + GRENZEN.codeGueltig });
    return { schritt: 'code', id, adresse };
  }

  #pruefen(id: string, eingabe: string): Ansicht {
    const v = this.#vorgaenge.get(id);
    if (!v) return { schritt: 'adresse', fehler: { adresse: ZU_ALT } };
    if (v.bestaetigt) return { schritt: 'angaben', id };
    const code = eingabe.replace(/\s/g, '');
    if (!/^\d{6}$/.test(code)) return { schritt: 'code', id, adresse: v.adresse, fehler: { code: 'Geben Sie die sechs Ziffern aus der E-Mail ein.' } };
    if (!timingSafeEqual(Buffer.from(code), Buffer.from(v.code))) {
      if (++v.versuche >= GRENZEN.versuche) {
        this.#vorgaenge.delete(id);
        return { schritt: 'adresse', adresse: v.adresse, fehler: { adresse: 'Der Code war zu oft falsch. Bitte fordern Sie einen neuen an.' } };
      }
      return { schritt: 'code', id, adresse: v.adresse, fehler: { code: 'Der Code stimmt nicht. Bitte vergleichen Sie ihn mit der E-Mail.' } };
    }
    v.bestaetigt = true;
    v.bis = this.#jetzt() + GRENZEN.angabenGueltig;
    return { schritt: 'angaben', id };
  }

  async #absenden(id: string, nameRoh: string, textRoh: string): Promise<Ansicht> {
    const v = this.#vorgaenge.get(id);
    if (!v?.bestaetigt) return { schritt: 'adresse', fehler: { adresse: ZU_ALT } };
    const name = nameRoh.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').trim();
    const text = saubererText(textRoh);
    const fehler: Fehler = {};
    if (!name) fehler['name'] = 'Geben Sie Ihren Namen oder ein Pseudonym ein.';
    else if (name.length > GRENZEN.name) fehler['name'] = `Kürzen Sie den Namen auf höchstens ${GRENZEN.name} Zeichen.`;
    if (!text) fehler['text'] = 'Schreiben Sie, warum Sie mitmachen möchten.';
    else if (text.length > GRENZEN.text) fehler['text'] = `Kürzen Sie den Text auf höchstens ${GRENZEN.text} Zeichen. Zurzeit sind es ${text.length}.`;
    if (Object.keys(fehler).length) return { schritt: 'angaben', id, name, text, fehler };
    this.#vorgaenge.delete(id); // sofort weg, damit ein Doppelklick nicht zweimal sendet
    try {
      await this.#post({ an: this.#postfach, antwortAn: v.adresse, betreff: `Bewerbung von ${name}`, text: `Name: ${name}\nE-Mail (mit Code bestätigt): ${v.adresse}\n\nWarum ich mitmachen möchte:\n\n${fremderText(text)}` });
    } catch (e) {
      melde(e);
      this.#vorgaenge.set(id, v);
      return { schritt: 'angaben', id, name, text, fehler: { senden: 'Die Bewerbung konnte nicht verschickt werden. Ihr Text steht noch hier. Bitte versuchen Sie es gleich noch einmal.' } };
    }
    return { schritt: 'fertig' };
  }
}

// Nur die Art des Fehlers ins Protokoll, keine Adressen oder Inhalte.
export const melde = (e: unknown): void => console.error('E-Mail nicht verschickt:', (e as { code?: string } | null)?.code ?? 'unbekannter Fehler');
