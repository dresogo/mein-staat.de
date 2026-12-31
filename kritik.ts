// Zwei Formulare mit demselben Schutz:
// kritik     Kritik am Projekt, auf Wunsch mit E-Mail-Adresse
// vorschlag  Vorschläge an den Staat, immer anonym, dafür mit Thema
// Nichts wird gespeichert, die Nachricht geht als E-Mail an das Postfach.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { fremderText, gueltigeAdresse, melde, saubererText, type Fehler, type Post } from './bewerbung.ts';

export type Art = 'kritik' | 'vorschlag';
export type KritikAnsicht = { schritt: 'schreiben'; marke: string; text?: string; adresse?: string; thema?: string; fehler?: Fehler } | { schritt: 'fertig' };

const STUNDE = 60 * 60_000;
export const KRITIK = { mindestens: 3_000, hoechstens: 12 * STUNDE, proAnschluss: 5, proStunde: 20, gesamt: 100, text: 4000, links: 3 };

export const THEMEN = [
  'Anträge und Formulare', 'Digitale Verwaltung', 'Steuern und Abgaben', 'Unternehmen und Selbstständige', 'Vereine und Ehrenamt',
  'Familie und Soziales', 'Gesundheit und Pflege', 'Bauen und Wohnen', 'Bildung und Ausbildung', 'Verkehr', 'Gesetze und Vorschriften', 'Anderes Thema',
];

export class Kritik {
  #art: Art;
  #schluessel = randomBytes(32);
  #benutzt = new Map<string, number>(); // Marke, gültig bis
  #gesendet: { anschluss: string; um: number }[] = [];
  #post: Post;
  #postfach: string;
  #name: string;
  #jetzt: () => number;

  constructor(o: { art: Art; post: Post; postfach: string; name: string; jetzt?: () => number }) {
    this.#art = o.art; this.#post = o.post; this.#postfach = o.postfach; this.#name = o.name; this.#jetzt = o.jetzt ?? Date.now;
  }

  // Jedes Formular bekommt eine unterschriebene Marke mit Uhrzeit. So müssen Programme das
  // Formular erst laden und warten, und jede Marke reicht für eine Nachricht.
  neu(): KritikAnsicht { return { schritt: 'schreiben', marke: this.#marke() }; }

  aufraeumen(): void {
    const t = this.#jetzt();
    for (const [m, bis] of this.#benutzt) if (bis <= t) this.#benutzt.delete(m);
    this.#gesendet = this.#gesendet.filter((s) => s.um > t - 24 * STUNDE);
  }

  async senden(feld: (name: string) => string, ip: string): Promise<KritikAnsicht> {
    this.aufraeumen();
    const anonym = this.#art === 'vorschlag';
    // Gemerkt wird nur ein Prüfwert, nie die IP-Adresse selbst.
    const anschluss = createHmac('sha256', this.#schluessel).update(ip).digest('base64url');
    const text = saubererText(feld('text'));
    const adresse = anonym ? '' : feld('adresse').trim();
    const thema = anonym ? feld('thema') : '';
    const marke = feld('marke');
    const nein = (fehler: Fehler): KritikAnsicht => ({ schritt: 'schreiben', marke: this.#gut(marke) ? marke : this.#marke(), text, adresse, thema: THEMEN.includes(thema) ? thema : '', fehler });

    const fehler: Fehler = {};
    if (anonym && !THEMEN.includes(thema)) fehler['thema'] = 'Wählen Sie ein Thema aus.';
    if (!text) fehler['text'] = anonym ? 'Schreiben Sie, was der Staat einfacher machen soll.' : 'Schreiben Sie, was Sie stört oder was Sie vorschlagen.';
    else if (text.length > KRITIK.text) fehler['text'] = `Kürzen Sie den Text auf höchstens ${KRITIK.text} Zeichen. Zurzeit sind es ${text.length}.`;
    else if ((text.match(/https?:\/\/|www\./gi)?.length ?? 0) > KRITIK.links) fehler['text'] = `Bitte höchstens ${KRITIK.links} Links angeben.`;
    if (adresse && !gueltigeAdresse(adresse)) fehler['adresse'] = 'Geben Sie eine vollständige E-Mail-Adresse ein oder lassen Sie das Feld leer.';
    if (Object.keys(fehler).length) return nein(fehler);

    if (!this.#gut(marke)) return nein({ senden: 'Bitte prüfen Sie Ihren Text kurz und schicken Sie ihn dann noch einmal ab.' });
    if (this.#gesendet.filter((s) => s.anschluss === anschluss).length >= KRITIK.proAnschluss) return nein({ senden: 'Von Ihrem Anschluss kamen heute schon mehrere Nachrichten. Bitte versuchen Sie es morgen wieder.' });
    if (this.#gesendet.length >= KRITIK.gesamt || this.#gesendet.filter((s) => s.um > this.#jetzt() - STUNDE).length >= KRITIK.proStunde) return nein({ senden: 'Gerade kommen sehr viele Nachrichten an. Bitte versuchen Sie es später noch einmal.' });

    // Vor dem Versand merken, damit gleichzeitige Anfragen nichts umgehen.
    this.#gesendet.push({ anschluss, um: this.#jetzt() });
    this.#benutzt.set(marke, this.#jetzt() + KRITIK.hoechstens);
    try {
      await this.#post({
        an: this.#postfach, betreff: anonym ? `Vorschlag an den Staat: ${thema}` : `Kritik oder Vorschlag zu ${this.#name}`,
        text: anonym ? `Thema: ${thema}\n\n${fremderText(text)}` : `E-Mail für eine Antwort: ${adresse ? `${adresse}\nAchtung, nicht bestätigt: Die Adresse kann falsch sein oder jemand anderem gehören.` : 'keine angegeben'}\n\n${fremderText(text)}`,
      });
    } catch (e) {
      melde(e);
      this.#benutzt.delete(marke);
      return nein({ senden: 'Ihre Nachricht konnte nicht verschickt werden. Ihr Text steht noch hier. Bitte versuchen Sie es gleich noch einmal.' });
    }
    return { schritt: 'fertig' };
  }

  #marke(um = String(this.#jetzt()), zufall = randomBytes(12).toString('base64url')): string {
    return `${um}.${zufall}.${createHmac('sha256', this.#schluessel).update(`${um}.${zufall}`).digest('base64url')}`;
  }

  #gut(marke: string): boolean {
    const [um = '', zufall = ''] = marke.split('.');
    const da = Buffer.from(marke);
    const soll = Buffer.from(this.#marke(um, zufall));
    const alter = this.#jetzt() - Number(um);
    return da.length === soll.length && timingSafeEqual(da, soll) && alter >= KRITIK.mindestens && alter < KRITIK.hoechstens && !this.#benutzt.has(marke);
  }
}
