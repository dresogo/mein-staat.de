import test from 'node:test';
import assert from 'node:assert/strict';
import { menue, schalter, seite, type Zustand } from '../beispiel/src/seiten.ts';
import { FACHAMT_ZU, ROLLEN, istFachamt, darfBereich, leseWechsel, rolleImAntrag, type Amtsrolle, type Fuer } from '../beispiel/src/konten.ts';
import { beispielAnfragen } from '../beispiel/src/anfrage.ts';
import { EIGENER_VEREIN, beispiele } from '../beispiel/src/zuschuss.ts';
import { beispielMaengel, handle, oeffentlich } from '../beispiel/src/mangel.ts';
import { LAGEN, beispielSuchen } from '../beispiel/src/wegweiser.ts';
import { standardZeiten } from '../beispiel/src/termine.ts';

const H = '2027-01-08';
const zustand = (o: { fuer?: Fuer; rolle?: Amtsrolle; ausgeblendet?: string[] } = {}): Zustand => ({ antraege: beispiele(H), anfragen: beispielAnfragen(H), maengel: beispielMaengel(H), felder: {}, anlagen: [], geaendert: [], suchen: beispielSuchen(), zeiten: standardZeiten(), fuer: 'ich', rolle: 'buero', ausgeblendet: [], ...o });
const buerger = (fuer: Fuer, wo: string) => seite(zustand({ fuer }), 'buerger', wo, [], H).text;
const amt = (rolle: Amtsrolle, wo: string) => seite(zustand({ rolle }), 'kommune', wo, [], H).text;
const alle = Object.keys(ROLLEN) as Amtsrolle[];
const BEREICHE = ['start', 'vorgaenge', 'haushalt', 'einstellungen', 'termine', 'anliegen', 'seite-neu', 'seite-kfz'];
const z = zustand();

test('Gesperrt klingt genau wie nicht vorhanden', () => {
  const weg = amt('buero', 'vf-999');
  assert.match(weg, /Nicht gefunden/);
  for (const a of z.antraege) for (const r of ['buero', 'betreuung'] as const) assert.equal(amt(r, a.id), weg, `${r} ${a.id}`);
  for (const a of z.anfragen) for (const r of alle.filter((x) => x !== 'buero')) assert.equal(amt(r, a.id), weg, `${r} ${a.id}`);
  for (const a of z.antraege.filter((x) => ['eingereicht', 'rueckfrage', 'freigabe', 'abgelehnt'].includes(x.status))) assert.equal(amt('kasse', a.id), weg, a.id);
  for (const a of z.antraege) assert.equal(buerger('ich', a.id), weg, a.id);
  for (const a of z.antraege.filter((x) => x.verein !== EIGENER_VEREIN)) assert.equal(buerger('verein', a.id), weg, a.id);
  for (const a of z.anfragen.filter((x) => x.wer !== 'Kim Beispiel')) assert.equal(buerger('ich', a.id), weg, a.id);
});
test('Jede Rolle öffnet nur ihre Bereiche, auch über die Adresszeile', () => {
  for (const r of alle) for (const wo of BEREICHE.slice(1)) assert.equal(/Nicht gefunden/.test(amt(r, wo)), !darfBereich(r, wo.split('-')[0]!), `${r} ${wo}`);
  for (const r of alle) for (const [ziel] of menue(zustand({ rolle: r }), 'kommune')) assert.ok(darfBereich(r, ziel));
  for (const r of alle) assert.doesNotMatch(amt(r, 'constructor'), /undefined/);
});
test('Listen verlinken nur Vorgänge, die sich mit derselben Rolle öffnen lassen', () => {
  for (const r of alle) for (const wo of BEREICHE) for (const [, id] of amt(r, wo).matchAll(/href="#((?:vf|fr|mm)-\d+)"/g)) assert.doesNotMatch(amt(r, id!), /Nicht gefunden/, `${r} ${wo} ${id}`);
  for (const f of ['ich', 'verein'] as const) for (const wo of ['start', 'vorgaenge', 'anliegen', 'mangel', 'meldungen']) for (const [, id] of buerger(f, wo).matchAll(/href="#((?:vf|fr|mm)-\d+)"/g)) assert.doesNotMatch(buerger(f, id!), /Nicht gefunden/, `${f} ${id}`);
});
test('Namen und Vorhaben tauchen nirgends auf, wo sie nicht hingehören', () => {
  const zwecke = z.antraege.map((a) => a.zweck);
  const leute = z.anfragen.map((a) => a.wer).filter((w) => w !== EIGENER_VEREIN);
  const orte = [...BEREICHE, ...z.antraege.map((a) => a.id), ...z.anfragen.map((a) => a.id)];
  for (const wo of orte) {
    for (const t of [...zwecke, ...leute, ...z.antraege.map((a) => a.verein)]) assert.ok(!amt('betreuung', wo).replace('Als Kim Beispiel ansehen', '').includes(t), `Betreuung ${wo} ${t}`);
    for (const t of zwecke) assert.ok(!amt('buero', wo).includes(t), `Bürgerbüro ${wo} ${t}`);
    for (const t of [...zwecke, ...z.antraege.flatMap((a) => [a.beschreibung, ...a.anlagen, ...a.rueckfragen.map((q) => q.frage)])]) assert.ok(!amt('kasse', wo).includes(t), `Kämmerei ${wo} ${t}`);
  }
});
test('Bürger sehen auf der Startseite alle Themen, Verein und Privates bleiben getrennt', () => {
  for (const f of ['ich', 'verein'] as const) for (const id of Object.keys(LAGEN)) assert.ok(buerger(f, 'start').includes(`#lage-${id}"`), id);
  for (const a of z.antraege) assert.ok(!buerger('ich', 'vorgaenge').includes(a.zweck));
  for (const a of z.anfragen.filter((x) => x.wer === 'Kim Beispiel')) assert.ok(!buerger('verein', 'vorgaenge').includes(`#${a.id}`));
  assert.match(buerger('ich', 'start'), /#als-verein\/start/);
  assert.match(buerger('ich', 'a-zuschuss'), /#als-verein\/zuschuss/, 'öffentliche Anliegen werden nie versteckt');
});
test('Vorschläge nennen ihren Grund und lassen sich ausblenden', () => {
  assert.match(buerger('ich', 'start'), /Weil Sie nach einem Umzug/);
  assert.doesNotMatch(buerger('verein', 'start'), /Weil Sie/);
  assert.doesNotMatch(seite(zustand({ ausgeblendet: ['parken'] }), 'buerger', 'start', [], H).text, /Weil Sie/);
});
test('Der Schalter kennt nur echte Konten', () => {
  assert.deepEqual(leseWechsel('als-kasse/vf-014', 'kommune'), { als: 'kasse', ziel: 'vf-014' });
  for (const wo of ['als-kasse/x', 'als-constructor/x', 'als-tostring/x']) assert.deepEqual(leseWechsel(wo, 'buerger'), { ziel: 'x' });
  assert.equal(leseWechsel('a-kfz', 'buerger').ziel, 'a-kfz');
  assert.equal(rolleImAntrag({ seite: 'buerger', fuer: 'ich' }), undefined);
  assert.doesNotMatch(schalter(z, 'buerger', '"><b>').text, /<b>/);
});
test('Mängel: Nur das zuständige Amt sieht den Vorgang, und zwar ohne Namen', () => {
  const weg = amt('buero', 'vf-999');
  for (const m of z.maengel) for (const r of alle) {
    if (r !== FACHAMT_ZU[m.stelle]) { assert.equal(amt(r, m.id), weg, `${r} ${m.id}`); for (const wo of BEREICHE) assert.ok(!amt(r, wo).includes(m.ort), `${r} ${wo} ${m.id}`); }
    else for (const wo of [m.id, 'start', 'vorgaenge']) assert.ok(!amt(r, wo).replace(m.text, '').replace(m.text, '').replace('Als Kim Beispiel ansehen', '').includes(m.wer), `${r} ${wo} ${m.id}`);
  }
  assert.equal(alle.filter(istFachamt).length, 4);
});
test('Mängel: Fremde sehen nur die geprüfte Fassung, Ungeprüftes gibt es für sie nicht', () => {
  const weg = buerger('verein', 'vf-999');
  for (const m of z.maengel) if (!oeffentlich(m)) assert.equal(buerger('verein', m.id), weg, m.id);
  for (const m of z.maengel) for (const wo of ['mangel', 'meldungen']) assert.equal(buerger('verein', wo).includes(`#${m.id}"`), !!oeffentlich(m) && (wo === 'meldungen' || m.stand === 'inArbeit'), `${wo} ${m.id}`);
  const zu = zustand({ fuer: 'verein' });
  const i = zu.maengel.findIndex((m) => m.id === 'mm-019');
  zu.maengel[i] = handle({ ...zu.maengel[i]!, foto: true }, 'kommune', '', { art: 'freigeben', ort: 'Bahnhofstraße', text: '<i>Loch</i>', foto: false }, H);
  const text = seite(zu, 'buerger', 'mm-019', [], H).text;
  assert.match(text, /&lt;i&gt;Loch/); assert.doesNotMatch(text, /<i>|Sascha|Nachbar|Mina|Parkplatz|vorhanden/);
});
test('Das Amt sieht den Antrag vor der Entscheidung, bei fehlenden Unterlagen kommt die Rückfrage zuerst', () => {
  const folge = (t: string, ...was: string[]) => { const n = was.map((w) => t.indexOf(`>${w}<`)); assert.ok(n.every((x, i) => x >= 0 && (i === 0 || x > n[i - 1]!)), was.join(', ')); };
  folge(amt('foerderung', 'vf-012'), 'Antrag', 'Automatische Vorprüfung', 'Rückfrage an den Verein stellen', 'Entscheidung vorschlagen');
  folge(amt('leitung', 'vf-013'), 'Antrag', 'Bescheid freigeben');
  folge(amt('tiefbau', 'mm-018'), 'Meldung', 'Wie ist der Stand?');
});
