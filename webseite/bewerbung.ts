import { GRENZEN, type Ansicht, type Fehler } from '../bewerbung.ts';
import type { Seite } from '../seite.config.ts';
import { rahmen, sicher } from './seiten.ts';

export type Feld = { freiwillig?: boolean; auswahl?: string[]; id: string; label: string; hinweis?: string; fehler?: string | undefined; wert?: string | undefined; art: string; mehrzeilig?: boolean };

export function feld(f: Feld): string {
  const beschrieben = [f.hinweis && `${f.id}-hinweis`, f.fehler && `${f.id}-fehler`].filter(Boolean).join(' ');
  const attr = `id="${f.id}" name="${f.id}" class="kern-form-input__input${f.fehler ? ' kern-form-input__input--error' : ''}"${f.freiwillig ? '' : ' required'} ${f.art}${beschrieben ? ` aria-describedby="${beschrieben}"` : ''}${f.fehler ? ' aria-invalid="true"' : ''}`;
  return `<div class="kern-form-input${f.fehler ? ' kern-form-input--error' : ''}">
<label class="kern-label" for="${f.id}">${f.label}</label>
${f.hinweis ? `<div class="kern-hint" id="${f.id}-hinweis">${f.hinweis}</div>` : ''}
${f.auswahl ? `<div class="kern-form-input__select-wrapper"><select ${attr.replace('kern-form-input__input--error', 'kern-form-input__select--error').replace('kern-form-input__input', 'kern-form-input__select')}><option value="">Bitte wählen</option>${f.auswahl.map((w) => `<option${w === f.wert ? ' selected' : ''}>${sicher(w)}</option>`).join('')}</select></div>` : f.mehrzeilig ? `<textarea ${attr}>\n${sicher(f.wert ?? '')}</textarea>` : `<input ${attr} value="${sicher(f.wert ?? '')}">`}
${f.fehler ? `<p class="kern-error" id="${f.id}-fehler"><span class="kern-icon kern-icon--danger kern-icon--small" aria-hidden="true"></span><span class="kern-body">${sicher(f.fehler)}</span></p>` : ''}
</div>`;
}

const formular = (schritt: string, id: string, felder: string, knopf: string): string => absenden('bewerbung', id ? { schritt, id } : { schritt }, felder, knopf);

export const absenden = (ziel: string, versteckt: Record<string, string>, felder: string, knopf: string): string => `<form method="post" action="${ziel}" novalidate>
${Object.entries(versteckt).map(([n, w]) => `<input type="hidden" name="${n}" value="${sicher(w)}">`).join('')}
<div class="falle" aria-hidden="true"><label>Bitte leer lassen <input name="kommentar" tabindex="-1" autocomplete="off"></label></div>
${felder}
<p><button class="kern-btn kern-btn--primary" type="submit"><span class="kern-label">${knopf}</span></button></p>
</form>`;

export const nichtVerschickt = (grund: string | undefined): string => (grund ? `<div class="kern-alert kern-alert--danger" role="alert"><div class="kern-alert__header"><span class="kern-icon kern-icon--danger" aria-hidden="true"></span><span class="kern-title">Nicht verschickt</span></div><div class="kern-alert__body"><p class="kern-body">${sicher(grund)}</p></div></div>` : '');

const nr = (n: number): string => `<p class="schritt">Schritt ${n} von 3</p>`;
export const erster = (f: Fehler | undefined, id: string): string => (f && Object.keys(f)[0] === id ? ' autofocus' : '');

function inhalt(s: Seite, a: Ansicht | undefined): { titel: string; html: string } {
  if (!a) return { titel: 'Bewerbung zurzeit nicht möglich', html: '<p>Das Formular ist gerade nicht erreichbar. Bitte versuchen Sie es später noch einmal.</p>' };
  const f = 'fehler' in a ? a.fehler : undefined;
  switch (a.schritt) {
    case 'adresse': return { titel: 'Zur Mitarbeit bewerben', html: `${nr(1)}
<p>Zuerst bestätigen Sie Ihre E-Mail-Adresse. Sie bekommen einen Code zugeschickt und schreiben danach, warum Sie mitmachen möchten.</p>
${formular('adresse', '', feld({ id: 'adresse', label: 'E-Mail-Adresse', hinweis: 'Dorthin geht auch die Antwort auf Ihre Bewerbung.', wert: a.adresse, fehler: f?.['adresse'], art: `type="email" autocomplete="email" maxlength="254"${erster(f, 'adresse')}` }), 'Code zuschicken')}
<p class="klein">Was mit Ihren Angaben passiert, steht unter <a class="kern-link" href="datenschutz.html#bewerbung">Datenschutz</a>.</p>` };
    case 'code': return { titel: 'Code eingeben', html: `${nr(2)}
<p>Der Code ist unterwegs an <strong class="adresse">${sicher(a.adresse)}</strong>. Er gilt ${GRENZEN.codeGueltig / 60_000} Minuten.</p>
${formular('code', a.id, feld({ id: 'code', label: 'Code aus der E-Mail', hinweis: 'Sechs Ziffern. Sehen Sie auch im Spam-Ordner nach.', fehler: f?.['code'], art: `type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12"${erster(f, 'code')}` }), 'Code prüfen')}
<p class="klein">Nichts angekommen oder vertippt? <a class="kern-link" href="bewerbung">Neu beginnen</a></p>` };
    case 'angaben': return { titel: 'Warum möchten Sie mitmachen?', html: `${nr(3)}
<p>Ihre E-Mail-Adresse ist bestätigt.</p>
${nichtVerschickt(f?.['senden'])}
${formular('angaben', a.id, feld({ id: 'name', label: 'Name', hinweis: 'Ein Pseudonym reicht.', wert: a.name, fehler: f?.['name'], art: `type="text" autocomplete="name" maxlength="${GRENZEN.name}"${erster(f, 'name')}` })
  + feld({ id: 'text', label: 'Begründung', hinweis: `Gern auch, welche Rolle Sie interessiert und wie viel Zeit Sie haben. Höchstens ${GRENZEN.text.toLocaleString("de-DE")} Zeichen.`, wert: a.text, fehler: f?.['text'], mehrzeilig: true, art: `rows="10" maxlength="${GRENZEN.text}"${erster(f, 'text')}` }), 'Bewerbung abschicken')}` };
    case 'fertig': return { titel: 'Ihre Bewerbung ist verschickt', html: `<p>Danke! Sie bekommen innerhalb von zwei Wochen eine Antwort per E-Mail, auch bei einer Absage.</p>
<p><a class="kern-link" href="index.html">Zurück zu ${sicher(s.name)}</a></p>` };
  }
}

export function bewerbungsseite(s: Seite, fertig: boolean, ansicht?: Ansicht): string {
  const { titel, html } = inhalt(s, ansicht);
  const fehler = ansicht && 'fehler' in ansicht && ansicht.fehler;
  return rahmen(s, fertig, {
    datei: 'bewerbung', titel: `${fehler ? 'Fehler: ' : ''}${titel}, ${s.name}`, beschreibung: `Bewerbung zur Mitarbeit bei ${s.name}.`,
    inhalt: `<article class="breite lesen bewerbung">\n<h1 class="kern-heading-x-large">${titel}</h1>\n${html}\n</article>`,
  });
}
