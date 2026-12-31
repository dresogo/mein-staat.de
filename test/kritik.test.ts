import test from 'node:test';
import assert from 'node:assert/strict';
import type { Nachricht } from '../bewerbung.ts';
import { KRITIK, Kritik } from '../kritik.ts';

function aufbauen() {
  const w = { uhr: 1_000_000, kaputt: false, post: [] as Nachricht[] };
  const k = new Kritik({ art: 'kritik', postfach: 'postfach@beispiel.test', name: 'x', jetzt: () => w.uhr, post: async (n) => { if (w.kaputt) throw new Error('kaputt'); w.post.push(n); } });
  const marke = (warten = KRITIK.mindestens): string => { const a = k.neu(); w.uhr += warten; return a.schritt === 'schreiben' ? a.marke : ''; };
  const sende = (f: Record<string, string>, wer = '10.0.0.1') => k.senden((n) => f[n] ?? '', wer);
  return { w, marke, sende };
}

test('Nachricht ohne Angaben kommt an, eine Adresse steht als unbestätigt darin und bekommt nie Post', async () => {
  const { w, marke, sende } = aufbauen();
  assert.equal((await sende({ marke: marke(), text: 'Zu\u202E kompliziert\r\nZeile 2' })).schritt, 'fertig');
  assert.match(w.post[0]!.text, /^E-Mail für eine Antwort: keine angegeben\n.*\n> Zu kompliziert\n> Zeile 2$/s);
  await sende({ marke: marke(), text: 'Bitte antworten', adresse: 'kim@beispiel.test' });
  assert.match(w.post[1]!.text, /kim@beispiel\.test\nAchtung, nicht bestätigt/);
  for (const n of w.post) { assert.equal(n.an, 'postfach@beispiel.test'); assert.equal(n.antwortAn, undefined); }
});

test('Programme scheitern: ohne, mit gefälschter, zu junger, alter oder schon benutzter Marke', async () => {
  const { w, marke, sende } = aufbauen();
  const text = 'Werbung';
  const gut = marke();
  const [um, zufall, u] = gut.split('.') as [string, string, string];
  for (const m of ['', '.', '..', 'x.y.z', `${Number(um) - 1}.${zufall}.${u}`, `${gut}=`, `${gut}.x`, `NaN.${zufall}.${u}`, marke(100)]) assert.equal((await sende({ marke: m, text })).schritt, 'schreiben', m);
  assert.equal((await sende({ marke: marke(KRITIK.hoechstens), text })).schritt, 'schreiben');
  assert.equal(w.post.length, 0);
  const einmal = marke();
  const drei = await Promise.all([1, 2, 3].map(() => sende({ marke: einmal, text })));
  assert.equal(drei.filter((a) => a.schritt === 'fertig').length, 1);
  assert.equal(w.post.length, 1);
});

test('Grenzen pro Anschluss, pro Stunde und am Tag', async () => {
  const { w, marke, sende } = aufbauen();
  for (let i = 0; i < 8; i++) await sende({ marke: marke(), text: 'x' });
  assert.equal(w.post.length, KRITIK.proAnschluss);
  for (let i = 0; i < 40; i++) await sende({ marke: marke(), text: 'x' }, `a${i}`);
  assert.equal(w.post.length, KRITIK.proStunde);
  for (let h = 0; h < 8; h++) { w.uhr += 60 * 60_000; for (let i = 0; i < 25; i++) await sende({ marke: marke(), text: 'x' }, `${h}-${i}`); }
  assert.equal(w.post.length, KRITIK.gesamt);
});

test('Fehler lassen den Text stehen, nach einem Ausfall klappt es mit derselben Marke', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { w, marke, sende } = aufbauen();
  for (const f of [{ text: '' }, { text: 'x'.repeat(KRITIK.text + 1) }, { text: 'http://a http://b www.c https://d' }, { text: 'x', adresse: 'kim' }, { text: "x", adresse: "a@b.test\nBcc: c@d.test" }] as Record<string, string>[]) {
    const a = await sende({ ...f, marke: marke() });
    assert.ok(a.schritt === 'schreiben' && a.fehler);
  }
  w.kaputt = true;
  const a = await sende({ marke: marke(), text: 'Mein Text' });
  assert.ok(a.schritt === 'schreiben' && a.text === 'Mein Text');
  w.kaputt = false;
  assert.equal((await sende({ marke: a.schritt === 'schreiben' ? a.marke : '', text: 'Mein Text' })).schritt, 'fertig');
});
