// Ansichten für Bewohnerparken, Sperrmüll, Hundesteuer, Urkunden und Fundsachen. Die Regeln stehen in leistung.ts.
import { html, Html } from './html.ts';
import { datum, euro, type Fehler } from './zuschuss.ts';
import { ICH } from './anfrage.ts';
import { BETRIEB } from './betrieb.ts';
import { siehtAuftrag, type Konto } from './konten.ts';
import { LEISTUNGEN, URKUNDEN, ergebnis, gesperrt, istLeistung, laeuft, pruefpunkte, type Auftrag, type Frage, type Fund, type LeistungId } from './leistung.ts';
import { ausweisBox, ausweisDaten, bestaetigt } from './ausweis.ts';
import { auswahl } from './meldungen.ts';
import { belege, dateiHinweis, fehlerliste, feld, gruppe, hinweis, knopf, kopf, kurz, link, nichtGefunden, paar, stationen, unterlagen, wechsel, zeichen, type Zeile, type Zustand } from './seiten.ts';

const STAND: Record<Auftrag['stand'], [string, string]> = {
  eingereicht: ['Wird geprüft', 'info'], rueckfrage: ['Rückfrage offen', 'warning'], zahlung: ['Zahlung offen', 'warning'], arbeit: ['In Arbeit', 'info'],
  fertig: ['Erledigt', 'success'], abgelehnt: ['Abgelehnt', 'danger'], zurueckgezogen: ['Zurückgezogen', 'info'],
};
export const auftragMarke = (a: Auftrag): Html => zeichen(a.leistung === 'anspruch' && a.stand === 'arbeit' ? ['Liegt bereit', 'success'] : STAND[a.stand]);
const SEITE: Record<LeistungId, string> = { parken: 'a-parken', sperrmuell: 'a-sperrmuell', hundan: 'a-hund-an', hundab: 'a-hund-ab', urkunde: 'a-urkunde', fund: 'a-fund-gefunden', anspruch: 'fundsachen' };
const mitArtikel = (a: Auftrag) => `${LEISTUNGEN[a.leistung].stelle === 'Bauhof' ? 'Der' : 'Das'} ${LEISTUNGEN[a.leistung].stelle}`;
/** Der Bauhof braucht zum Abholen nur die Anschrift. Den Namen zeigt ihm die Webapp nicht. */
const werFuersAmt = (a: Auftrag) => (a.leistung === 'sperrmuell' ? a.angaben['anschrift']! : a.wer);
export const auftragZeile = (a: Auftrag, buerger: boolean): Zeile => ({ id: a.id, titel: LEISTUNGEN[a.leistung].name, klein: buerger ? LEISTUNGEN[a.leistung].stelle : werFuersAmt(a), mitte: auftragMarke(a), rechts: kurz(a.verlauf.at(-1)!.am) });

/** Liest „antrag-anspruch-fs-001“ und „antrag-urkunde-1“. */
export function leseAntrag(wo: string): { id: LeistungId; rest: string } | undefined {
  const [, id = '', rest = ''] = /^antrag-([a-z]+)(?:-(.+))?$/.exec(wo) ?? [];
  return istLeistung(id) ? { id, rest } : undefined;
}
export const vorwahl = (id: LeistungId, rest: string): string | undefined => (id === 'urkunde' && /^\d$/.test(rest) ? URKUNDEN[Number(rest)] : undefined);
export const feldId = (l: LeistungId, f: string) => `l-${l}-${f}`;

/* ---------- Bürger ---------- */
/** Anträge für Privatpersonen, während Kim gerade für den Verein handelt. */
export const nurPrivat = (wo: string, titel: string): Html => html`${kopf(titel, 'Das geht nur für Sie selbst. Gerade handeln Sie für den Verein.')}<div class="knoepfe">${link('Für mich selbst weitermachen', `als-ich/${wo}`)}</div>`;

const frage = (z: Zustand, f: Fehler[], l: LeistungId, q: Frage, heute: string): Html => {
  const id = feldId(l, q.id);
  if (q.art === 'wahl') return auswahl(z, f, id, q.name, q.optionen!(heute));
  return feld(z, f, id, q.name, { ...(q.hilfe ? { hilfe: q.hilfe } : {}), mehrzeilig: q.art === 'lang', wahl: !!q.leerErlaubt, ...(q.art === 'datum' ? { typ: 'date' } : {}) });
};
export function antragNeu(z: Zustand, wo: string, f: Fehler[], heute: string): Html {
  const ziel = leseAntrag(wo);
  if (!ziel) return nichtGefunden();
  const { id, rest } = ziel;
  const l = LEISTUNGEN[id];
  const fund = id === 'anspruch' ? z.funde.find((x) => x.id === rest && x.stand === 'da') : undefined;
  if (id === 'anspruch' && !fund) return nichtGefunden();
  if (z.fuer !== 'ich') return nurPrivat(wo, l.titel);
  const sperre = gesperrt(id, z.inhaber.ich, z.auftraege, heute, fund?.id);
  const zurueck = html`<p><a class="kern-link" href="#${id === 'urkunde' && rest !== '0' && rest ? ['', 'a-urkunde-ehe', 'a-urkunde-sterbe'][Number(rest)] ?? 'a-urkunde' : SEITE[id]}">Zurück</a></p>`;
  const anfang = html`${zurueck}${kopf(l.titel, l.text)}`;
  if (sperre) return html`${anfang}${hinweis('info', 'Gerade nicht möglich', sperre)}<div class="knoepfe">${link('Meine Vorgänge ansehen', 'vorgaenge', 'secondary')}</div>`;
  if (l.ausweis && !bestaetigt(z, id)) return html`${anfang}<div class="schmal">${ausweisBox(z, id, wo)}</div>`;
  return html`${anfang}<div class="schmal">
    ${fund && html`<dl class="kern-description-list">${paar('Sache', fund.was)}${paar('Gefunden', `${datum(fund.am)}, ${fund.ort}`)}</dl>`}
    ${l.ausweis && hinweis('success', 'Mit dem Ausweis bestätigt', html`${ausweisDaten(z, id)}<p class="kern-body">Die Bestätigung gilt nur für diesen Antrag.</p>`)}
    ${fehlerliste(f)}<form id="leistung" novalidate class="formular">${l.fragen.map((q) => frage(z, f, id, q, heute))}
      ${l.unterlagen.length > 0 && html`<fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Unterlagen</legend><div class="kern-fieldset__body"><p class="kern-body">${dateiHinweis()}</p>${unterlagen(z, `antrag-${id}`, l.unterlagen)}</div></fieldset>`}
      ${l.neben && html`<p class="neben">${l.neben}</p>`}
      ${l.gebuehrText && html`<p class="kern-body"><b>${id === 'hundan' ? 'Steuer' : 'Gebühr'}: ${l.gebuehrText}.</b> Sie zahlen erst nach der Prüfung.</p>`}
      <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">${l.absenden}</span></button></form></div>`;
}

/** Öffentliche Liste. Das Merkmal bleibt draußen, sonst könnte jeder die Sache für sich beanspruchen. */
export function fundsachen(z: Zustand): Html {
  const da = z.funde.filter((x) => x.stand === 'da').sort((a, b) => b.am.localeCompare(a.am));
  return html`<p><a class="kern-link" href="#a-fund-verloren">Zurück zu Etwas verloren</a></p>${kopf('Abgegebene Sachen', 'Das liegt gerade im Fundbüro von Musterstadt. Wer etwas zurückhaben will, muss es genauer beschreiben, als es hier steht.', link('Fund melden', 'antrag-fund', 'secondary'))}
    ${da.length ? html`<ul class="auswahl">${da.map((x) => html`<li><div><b>${x.was}</b><p>Gefunden am ${datum(x.am)}, ${x.ort}</p></div><a class="kern-btn kern-btn--secondary" href="#antrag-anspruch-${x.id}" aria-label="Das gehört mir: ${x.was}"><span class="kern-label">Das gehört mir</span></a></li>`)}</ul>` : html`<p class="kern-body">Gerade liegt nichts im Fundbüro.</p>`}
    <div class="weiter"><p><b>Nicht dabei?</b> Manches kommt erst nach einigen Tagen an. Das Bürgerbüro hilft bei Fragen weiter.</p>${link('Frage stellen', 'frage', 'secondary')}</div>`;
}

/* ---------- Vorgang ---------- */
const box = (titel: string, inhalt: Html, art = '') => html`<section class="aufgabe ${art}"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
function weg(a: Auftrag): Html | false {
  if (a.stand === 'abgelehnt' || a.stand === 'zurueckgezogen') return false;
  const l = LEISTUNGEN[a.leistung];
  const schritte = [['', a.leistung === 'fund' || a.leistung === 'anspruch' ? 'Meldung' : 'Antrag'], ['pruefung', 'Prüfung'], ...(a.gebuehr ? [['zahlung', 'Zahlung']] : []), ...(l.arbeit ? [['arbeit', l.arbeit[0]]] : []), ['fertig', 'Erledigt']] as [string, string][];
  const jetzt = a.stand === 'fertig' ? schritte.length : schritte.findIndex(([s]) => s === (a.stand === 'rueckfrage' || a.stand === 'eingereicht' ? 'pruefung' : a.stand));
  return stationen(schritte.map(([, name]) => name), jetzt, 'Stand des Vorgangs');
}
function angaben(z: Zustand, a: Auftrag, amt: boolean): Html {
  const l = LEISTUNGEN[a.leistung];
  const wert = (q: Frage) => { const w = a.angaben[q.id]!; return q.art === 'datum' || (a.leistung === 'sperrmuell' && q.id === 'tag') ? datum(w) : w; };
  return html`<section><h2 class="kern-heading-medium">Angaben</h2><dl class="kern-description-list">${amt && a.leistung !== 'sperrmuell' && paar('Von', a.wer)}${l.fragen.filter((q) => a.angaben[q.id]).map((q) => paar(q.kurz, wert(q)))}${l.unterlagen.length > 0 && paar('Unterlagen', belege(z, a.id, a.anlagen))}${a.gebuehr > 0 && paar(a.leistung === 'hundan' ? 'Steuer bis Jahresende' : 'Gebühr', euro(a.gebuehr))}</dl></section>`;
}
function bescheid(a: Auftrag, amt: boolean): Html {
  const e = ergebnis(a);
  const anfechtbar = a.stand === 'abgelehnt' || a.leistung === 'hundan' || a.leistung === 'parken';
  return html`<article class="bescheid" aria-label="${e.titel}"><p class="stempel">Beispiel, ohne Gültigkeit</p>
    <p>Stadt Musterstadt<br>${LEISTUNGEN[a.leistung].stelle}</p>${!(amt && a.leistung === 'sperrmuell') && html`<p>An ${a.wer}</p>`}
    <p class="rechts">${datum(a.bescheidAm!)}<br>Aktenzeichen ${a.id.toUpperCase()}</p><h3>${e.titel}</h3>${e.saetze.map((s) => html`<p>${s}</p>`)}
    ${anfechtbar && html`<p class="neben">Im echten Betrieb steht hier die Rechtsbehelfsbelehrung.</p>`}</article>`;
}
const verlauf = (a: Auftrag, s: Konto['seite']) => html`<section><h2 class="kern-heading-medium">Verlauf</h2><ol class="nachrichten">${a.verlauf.map((v) => html`<li class="${v.von === s && 'eigene'}"><p><b>${v.was}</b></p>${v.text && html`<p>${v.text}</p>`}<small>${v.von === 'kommune' ? LEISTUNGEN[a.leistung].stelle : s === 'buerger' ? 'Sie' : a.leistung === 'sperrmuell' ? 'Anmeldende Person' : a.wer}, ${kurz(v.am)}</small></li>`)}</ol></section>`;

export function auftrag(z: Zustand, a: Auftrag, k: Konto, f: Fehler[], heute: string): Html {
  if (!siehtAuftrag(a, k)) return nichtGefunden();
  const amt = k.seite === 'kommune';
  const papier = a.bescheidAm && html`<section><h2 class="kern-heading-medium">${amt ? 'Das hat die Person bekommen' : 'Schreiben vom Amt'}</h2>${bescheid(a, amt)}</section>`;
  return html`<p><a class="kern-link" href="#vorgaenge">Zurück zu den Vorgängen</a></p>${kopf(LEISTUNGEN[a.leistung].name, html`${amt ? werFuersAmt(a) : LEISTUNGEN[a.leistung].stelle}, Aktenzeichen ${a.id.toUpperCase()}`, auftragMarke(a))}${weg(a)}
    <div class="schmal">${amt ? [angaben(z, a, true), fuersAmt(z, a, f, heute), papier] : [fuerMich(z, a, f), papier, angaben(z, a, false)]}${verlauf(a, k.seite)}</div>`;
}

function bezahlen(z: Zustand, a: Auftrag): Html {
  const titel = `${euro(a.gebuehr)} bezahlen`;
  if (!BETRIEB.dienste.zahlung) return box(titel, html`<p class="kern-body">Der Bezahldienst ist hier noch nicht angeschlossen. Bitte bezahlen Sie im Bürgerbüro.</p>`);
  return box(titel, html`${z.zahlung === 'offen' && hinweis('info', 'Die Zahlung ist noch nicht bestätigt', 'Haben Sie schon bezahlt, geht es hier von selbst weiter. Haben Sie abgebrochen, machen Sie mit dem Knopf dort weiter.')}
    ${(z.zahlung === 'gescheitert' || z.zahlung === 'abgebrochen') && hinweis('warning', z.zahlung === 'abgebrochen' ? 'Sie haben die Zahlung abgebrochen' : 'Die Zahlung hat nicht geklappt', 'Es wurde nichts abgebucht. Sie können es noch einmal versuchen.')}
    <p class="kern-body">Sie bezahlen beim Bezahldienst der Stadt. Kontodaten geben Sie nur dort ein, nie auf dieser Seite.</p>
    <form method="post" action="/bezahlen"><input type="hidden" name="vorgang" value="${a.id}"><button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">${z.zahlung === 'offen' ? 'Weiter bezahlen' : 'Jetzt bezahlen'}</span></button></form>
    ${BETRIEB.dienste.zahlung === 'test' && html`<p class="neben">Der Bezahldienst ist hier nachgestellt. Es fließt kein Geld.</p>`}`);
}
function fuerMich(z: Zustand, a: Auftrag, f: Fehler[]): Html {
  const l = LEISTUNGEN[a.leistung];
  const zurueckziehen = html`<details class="aufgabe"><summary class="kern-title">Doch nicht nötig?</summary><p class="kern-body">Sie können zurückziehen, solange das Amt noch nicht entschieden hat.</p><div class="knoepfe">${knopf('Zurückziehen', 'l-zurueckziehen', 'secondary')}</div></details>`;
  switch (a.stand) {
    case 'eingereicht': return html`${wechsel('buerger', l.amt, a.id, `${mitArtikel(a)} prüft Ihre Angaben und antwortet hier.`)}${zurueckziehen}`;
    case 'rueckfrage': {
      const fehlt = l.unterlagen.filter((x) => !a.anlagen.includes(x));
      return html`${box('Rückfrage beantworten', html`<blockquote>${a.verlauf.at(-1)!.text}</blockquote>${fehlerliste(f)}${feld(z, f, 'l-antwort', 'Ihre Antwort', { mehrzeilig: true })}
        ${fehlt.length > 0 && html`<p class="kern-body"><b>Unterlagen nachreichen</b></p>${unterlagen(z, a.id, fehlt)}`}<div class="knoepfe">${knopf('Antwort senden', 'l-antworten')}</div>`)}${zurueckziehen}`;
    }
    case 'zahlung': return BETRIEB.echt ? bezahlen(z, a) : box(`${euro(a.gebuehr)} bezahlen`, html`<p class="kern-body">Hier führt später ein Knopf zum Bezahldienst der Stadt. Im Beispiel fließt kein Geld, und die Seite fragt nie nach Kontodaten.</p><div class="knoepfe">${knopf('Zahlung nachstellen', 'l-zahlen')}</div>`);
    case 'arbeit': return a.leistung === 'anspruch' ? hinweis('success', 'Bereit zum Abholen', html`<p class="kern-body">Bringen Sie Ihren Ausweis ins Bürgerbüro mit. <a class="kern-link" href="#termin-ausweis">Termin buchen</a></p>`)
      : wechsel('buerger', l.amt, a.id, a.leistung === 'urkunde' ? 'Das Standesamt druckt die Urkunde und verschickt sie.' : `Der Bauhof kommt am ${datum(a.angaben['tag']!)}.`);
    case 'zurueckgezogen': return hinweis('info', 'Zurückgezogen', 'Dieser Vorgang ist beendet. Sie können jederzeit einen neuen beginnen.');
    default: return html``;
  }
}

/* ---------- Amt ---------- */
function fuersAmt(z: Zustand, a: Auftrag, f: Fehler[], heute: string): Html {
  const l = LEISTUNGEN[a.leistung];
  const eigener = a.wer === ICH;
  const nur = (...felder: string[]) => fehlerliste(f.filter((x) => felder.includes(x.feld)));
  const klappe = (titel: string, id: string, name: string, tun: string, text: string, auf = false) => html`<details class="aufgabe" ${(auf || f.some((x) => x.feld === id)) && new Html('open')}><summary class="kern-title">${titel}</summary>${nur(id)}${feld(z, f, id, name, { mehrzeilig: true })}<div class="knoepfe">${knopf(text, tun, 'secondary')}</div></details>`;
  const warte = (text: string) => (eigener ? wechsel('kommune', 'ich', a.id, text) : html`<p class="kern-body">${text}</p>`);
  const person = a.leistung === 'sperrmuell' ? 'Die Person' : a.wer;
  switch (a.stand) {
    case 'eingereicht': {
      const punkte = pruefpunkte(a, z.auftraege, z.funde, heute);
      const fehlt = punkte.some((p) => !p.ok);
      const fund = a.fund ? z.funde.find((x) => x.id === a.fund) : undefined;
      const entscheiden = box('Entscheiden', html`${nur('k-was', 'k-ort', 'konto')}${a.leistung === 'fund'
        ? html`<p class="kern-body">So erscheint der Fund in der öffentlichen Liste. Nennen Sie nichts, woran nur die Person die Sache erkennt, der sie gehört.</p>${feld(z, f, 'k-was', 'Bezeichnung')}${feld(z, f, 'k-ort', 'Fundort')}`
        : html`<p class="kern-body">${ZUSTIMMUNG[a.leistung]}</p>`}<div class="knoepfe">${knopf(l.knopf, 'l-annehmen')}</div>`);
      const nachfragen = klappe('Rückfrage stellen', 'k-frage', 'Ihre Frage', 'l-fragen', 'Rückfrage senden', fehlt);
      return html`${fund && html`<section class="intern"><h2 class="kern-heading-medium">So liegt die Sache im Fundbüro</h2><p class="neben">Nur für das Amt. ${a.wer} sieht das nicht.</p><dl class="kern-description-list">${paar('Sache', fund.was)}${paar('Gefunden', `${datum(fund.am)}, ${fund.ort}`)}${paar('Erkennungsmerkmal', fund.merkmal)}</dl></section>`}
        ${punkte.length > 0 && box('Automatische Vorprüfung', html`<ul class="punkte">${punkte.map((p) => html`<li><span class="kern-icon kern-icon--${p.ok ? 'success' : 'warning'}" role="img" aria-label="${p.ok ? 'In Ordnung' : 'Bitte prüfen'}"></span><span>${p.text}</span></li>`)}</ul><p class="neben">Die Entscheidung trifft immer ein Mensch.</p>`, 'ruhig')}
        ${fehlt ? [nachfragen, entscheiden] : [entscheiden, nachfragen]}${klappe('Ablehnen', 'k-grund', 'Begründung', 'l-ablehnen', 'Ablehnung senden')}`;
    }
    case 'rueckfrage': return warte(`${person} beantwortet Ihre Rückfrage.`);
    case 'zahlung': return warte(`${person} bezahlt ${euro(a.gebuehr)}. Danach geht es ${l.nachZahlung === 'arbeit' ? 'bei Ihnen weiter' : 'automatisch weiter'}.`);
    case 'arbeit': return box(l.arbeit![0], html`<p class="kern-body">${a.leistung === 'sperrmuell' ? `Abholung am ${datum(a.angaben['tag']!)}.` : a.leistung === 'urkunde' ? 'Die Gebühr ist bezahlt. Drucken und versenden Sie die Urkunde.' : 'Prüfen Sie beim Abholen den Ausweis.'}</p><div class="knoepfe">${knopf(l.arbeit![1], 'l-erledigen')}</div>`);
    default: return html``;
  }
}
const ZUSTIMMUNG: Record<Exclude<LeistungId, 'fund'>, string> = {
  parken: 'Mit der Genehmigung geht die Aufforderung zur Zahlung hinaus. Der Ausweis gilt nach der Zahlung.', sperrmuell: 'Die Person bekommt den Abholtag bestätigt.',
  hundan: 'Damit geht der Steuerbescheid hinaus.', hundab: 'Damit endet die Hundesteuer für diesen Hund.', urkunde: 'Danach bezahlt die Person die Gebühr, und Sie verschicken die Urkunde.',
  anspruch: 'Stimmt die Beschreibung mit dem Erkennungsmerkmal überein, liegt die Sache zum Abholen bereit.',
};

/** Was in einem Amt gerade zu tun ist. */
export const amtsAufgaben = (z: Zustand, k: Konto): Zeile[] => z.auftraege.filter((a) => siehtAuftrag(a, k) && (a.stand === 'eingereicht' || a.stand === 'arbeit')).map((a) => ({
  ...auftragZeile(a, false), titel: `${LEISTUNGEN[a.leistung].name}: ${a.stand === 'arbeit' ? LEISTUNGEN[a.leistung].arbeit![0] : 'Prüfen'}`,
  rechts: a.leistung === 'sperrmuell' ? `Abholtag ${kurz(a.angaben['tag']!)}` : `seit ${kurz(a.verlauf.at(-1)!.am)}`,
}));
const FUND: Record<Fund['stand'], [string, string]> = { da: ['Liegt im Fundbüro', 'info'], reserviert: ['Wartet auf Abholung', 'warning'], abgeholt: ['Abgeholt', 'success'] };
export const fundbuero = (z: Zustand): Html => html`<section><h2 class="kern-heading-medium">Im Fundbüro</h2><ul class="auswahl">${[...z.funde].sort((a, b) => b.am.localeCompare(a.am)).map((x) => html`<li><div><b>${x.was}</b><p>${datum(x.am)}, ${x.ort}. ${x.merkmal}</p></div>${zeichen(FUND[x.stand])}</li>`)}</ul></section>`;
export const auftragsListe = (z: Zustand, k: Konto, titel: string): Html => gruppe(titel, z.auftraege.filter((a) => siehtAuftrag(a, k)).sort((a, b) => b.verlauf.at(-1)!.am.localeCompare(a.verlauf.at(-1)!.am)).map((a) => auftragZeile(a, false)), 'Noch keine Anträge.');

/** Was Bürger bei einem Antrag selbst tun müssen. */
export function zuErledigen(a: Auftrag): [string, string, string][] {
  const l = LEISTUNGEN[a.leistung];
  if (a.stand === 'rueckfrage') return [[a.id, `${l.name}: Frage beantworten`, `${mitArtikel(a)} braucht noch eine Angabe.`]];
  if (a.stand === 'zahlung') return [[a.id, `${l.name}: ${euro(a.gebuehr)} bezahlen`, `${mitArtikel(a)} hat zugestimmt.`]];
  return a.leistung === 'anspruch' && a.stand === 'arbeit' ? [[a.id, 'Fundsache abholen', 'Sie liegt im Bürgerbüro bereit.']] : [];
}
export const auftragFertig = (a: Auftrag): boolean => !laeuft(a);
