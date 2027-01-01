// Videogespräche über den nachgestellten Videodienst: Wer kommt hinein, und wann ist der Raum wieder weg?
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Video } from '../webapp/video.ts';
import { aufbau, hindernis, type Aufbau } from './webapp-hilfe.ts';

test('Videogespräch in der Webapp', { skip: hindernis }, async (t) => {
  let a!: Aufbau; let sascha!: Awaited<ReturnType<Aufbau['browser']>>; let buero = sascha;
  before(async () => {
    a = await aufbau(); sascha = await a.browser('sascha'); buero = await a.browser('buero');
    await a.besitzer`update vorgaenge set daten = daten || '{"termin":"2030-01-07T10:00","video":"geplant"}' where id = 'fr-042'`;
  });
  after(async () => { await a.stoppe(); });
  const link = (s: string): string => /href="([^"]+)" target="_blank" rel="noopener noreferrer"/.exec(s)?.[1] ?? '';
  let raum = '';

  await t.test('[22] Ohne Zutun des Amtes gibt es keinen Raum', async () => {
    await sascha.app('fr-042', { was: 'hereinlassen' }).catch(() => {});
    const s = (await sascha.app('fr-042', { was: 'warten' })).inhalt;
    assert.ok(s.includes('Sie sind im Warteraum') && !link(s)); assert.equal(a.dienste.raeume.size, 0);
  });

  await t.test('Nach dem Hereinlassen treffen sich beide im selben Raum', async () => {
    raum = link((await buero.app('fr-042', { was: 'hereinlassen' })).inhalt);
    assert.ok(raum.startsWith(a.dienste.video.seite), raum);
    for (const s of await Promise.all([sascha.app('fr-042'), buero.app('fr-042')])) assert.equal(link(s.inhalt), raum);
    assert.equal(a.dienste.raeume.size, 1); assert.equal((await fetch(raum)).status, 200);
    assert.deepEqual([...a.dienste.raeume.values()][0]!.anfrage, { password: null, enable_sip: false, waiting_room: false }); // kein Name, kein Anliegen
  });

  await t.test('[22] Andere bekommen den Link nicht, auch nicht aus der Datenbank', async () => {
    for (const k of ['mina', 'kim', 'steuer']) assert.ok(!(await (await a.browser(k)).app('fr-042')).inhalt.includes('/video/'), k);
    const sieht = (inhaber: string) => a.db.app.begin(async (sql) => { await sql`select set_config('app.inhaber', ${inhaber}, true)`; return (await sql`select link from raeume`).length; });
    const [x] = await a.besitzer<{ inhaber: string }[]>`select inhaber from vorgaenge where id = 'fr-042'`;
    assert.deepEqual([await sieht(x!.inhaber), await sieht('p999')], [1, 0]);
  });

  await t.test('Nach dem Auflegen ist der Raum weg, auch wenn der Dienst erst nicht antwortet', async () => {
    const echt = a.dienste.video.steuerung; a.dienste.video.steuerung = 'http://127.0.0.1:9';
    const s = (await sascha.app('fr-042', { was: 'auflegen' })).inhalt;
    assert.ok(!link(s)); assert.equal(a.dienste.raeume.size, 1);
    a.dienste.video.steuerung = echt;
    await new Video(a.dienste.video, a.db).raeumeAuf();
    assert.equal(a.dienste.raeume.size, 0); assert.equal((await a.besitzer`select from raeume`).length, 0);
    assert.equal((await fetch(raum)).status, 404);
  });

  await t.test('Fällt der Dienst aus, sagt die Seite das und versucht es wieder', async () => {
    const echt = a.dienste.video.steuerung; a.dienste.video.steuerung = 'http://127.0.0.1:9';
    await a.besitzer`update vorgaenge set daten = daten || '{"video":"laeuft"}' where id = 'fr-042'`;
    assert.ok((await sascha.app('fr-042')).inhalt.includes('antwortet gerade nicht'));
    a.dienste.video.steuerung = echt;
    assert.ok(link((await sascha.app('fr-042')).inhalt));
  });
});
