import assert from 'node:assert/strict';
import { it } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { Abgelehnt, DATEI, dateiName, pruefeDatei } from '../webapp/dateipruefung.ts';
import { PDF } from './webapp-hilfe.ts';

const nein = (b: Buffer, was: RegExp) => assert.throws(() => pruefeDatei(b), (f) => f instanceof Abgelehnt && was.test(f.message), b.toString('latin1').slice(0, 80));
const pdf = (...objekte: (string | Buffer)[]) => Buffer.concat([Buffer.from('%PDF-1.7\n'), ...objekte.map((o) => Buffer.from(o)), Buffer.from('\ntrailer<</Root 1 0 R>>\n%%EOF')]);
const liste = (inhalt: string, kopf = '/Type/ObjStm/Filter/FlateDecode') => { const d = deflateSync(inhalt); return pdf(`5 0 obj<<${kopf}/N 1/First 4/Length ${d.length}>>stream\n`, d, '\nendstream endobj'); };

it('nimmt nur PDF, JPEG und PNG an [23]', () => {
  for (const b of ['', 'hallo', '<svg onload=alert(1)>', 'MZ\x90\0', 'PK\x03\x04', 'GIF89a', ' %PDF-1.4', '<html>%PDF-1.4']) nein(Buffer.from(b, 'latin1'), /keine PDF|beschädigt/);
  nein(Buffer.concat([PDF, Buffer.alloc(DATEI.hoechstens)]), /größer/);
  assert.equal(pruefeDatei(PDF).typ, 'application/pdf');
});
it('lehnt PDF-Dateien mit Programmen ab, auch versteckt [23]', () => {
  for (const t of ['/S/JavaScript/JS(app.alert(1))', '/S /J#61vaScript', '/JS 7 0 R', '/S/Launch/F(cmd.exe)', '/Type/EmbeddedFile', '/Names<</EmbeddedFiles 3 0 R>>', '/XFA 4 0 R', '/S/SubmitForm']) {
    nein(pdf(`1 0 obj<<${t}>>endobj`), /Programme/);
    nein(liste(`6 0 <<${t}>>`), /Programme/);
    nein(liste(`6 0 <<${t}>>`, '/Filter/FlateDecode'), /Programme/); // ohne den Namen der Liste
  }
  nein(pdf('trailer<</Encrypt 5 0 R>>'), /Passwort/);
  nein(liste('x', '/Type/ObjStm/Filter/LZWDecode'), /nicht prüfen/); nein(liste('x', '/Type/ObjStm/Filter[/ASCIIHexDecode/FlateDecode]'), /nicht prüfen/);
  nein(pdf('5 0 obj<</Type/ObjStm/Filter/FlateDecode/N 1/First 4>>stream\nkaputt\nendstream'), /nicht prüfen/);
  nein(pdf(`5 0 obj<</Type/ObjStm${' '.repeat(5_000)}/Filter/FlateDecode/N 1/First 4>>stream\n`, deflateSync('6 0 <<>>'), '\nendstream'), /nicht prüfen/); // der Kopf ist zu lang, um ihn zu finden
  nein(liste('a'.repeat(DATEI.entpackt + 1)), /nicht prüfen/); // entpackt sich auf mehr als erlaubt
  const viele = Date.now(); nein(pdf('stream\n'.repeat(1_000_000)), /nicht prüfen/); assert.ok(Date.now() - viele < 5_000);
  // Was in normalen Dateien vorkommt, geht durch.
  for (const gut of [liste('6 0 <</Type/Page/Title(JavaScript)>>'), pdf('1 0 obj<</OpenAction[3 0 R/Fit]/S/URI/URI(https://beispiel.test)>>endobj'), pdf('5 0 obj<</Filter/DCTDecode>>stream\n\xff\xd8 /XY \nendstream')]) assert.equal(pruefeDatei(gut).typ, 'application/pdf');
});

const abschnitt = (art: number, inhalt: Buffer) => { const k = Buffer.from([0xff, art, 0, 0]); k.writeUInt16BE(inhalt.length + 2, 2); return Buffer.concat([k, inhalt]); };
const sof = (b: number, h: number) => { const x = Buffer.alloc(9); x[0] = 8; x.writeUInt16BE(h, 1); x.writeUInt16BE(b, 3); x[5] = 1; return abschnitt(0xc0, x); };
const exif = Buffer.from('Exif\0\0II*\0\x08\0\0\0\x02\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\x25\x88\x04\0\x01\0\0\0\x26\0\0\0\0\0\0\0GPS 49.0 N', 'latin1');
const jpeg = (b = 10, h = 10) => Buffer.concat([Buffer.from([0xff, 0xd8]), abschnitt(0xe1, exif), abschnitt(0xfe, Buffer.from('Kommentar')), sof(b, h), abschnitt(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4, 0xff, 0xd9]), Buffer.from('PK\x03\x04 angehängt')]);
it('entfernt aus JPEG Aufnahmeort, Kommentare und Angehängtes, aber nicht die Drehung', () => {
  const { typ, inhalt } = pruefeDatei(jpeg());
  assert.equal(typ, 'image/jpeg');
  const t = inhalt.toString('latin1');
  assert.ok(!/GPS|Kommentar|PK/.test(t)); assert.ok(t.endsWith('\xff\xd9')); assert.ok(t.includes('\x01\x02\xff\0\x03\xff\xd0\x04'));
  assert.equal(inhalt[2 + 4 + 6 + 8 + 2 + 9], 6); // die Drehung aus den Kameradaten
  assert.equal(pruefeDatei(inhalt).inhalt.compare(inhalt), 0);
  nein(jpeg(30_001, 1), /Bildpunkte/); nein(jpeg(20_000, 20_000), /Bildpunkte/); nein(jpeg().subarray(0, 60), /beschädigt|unvollständig/); nein(Buffer.from([0xff, 0xd8, 0xff]), /beschädigt/);
});
const stueck = (art: string, d: Buffer) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(art, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const png = (b = 2) => { const k = Buffer.alloc(13); k.writeUInt32BE(b); k.writeUInt32BE(2, 4); k[8] = 8; return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), stueck('IHDR', k), stueck('tEXt', Buffer.from('Ort\0Musterstadt')), stueck('IDAT', deflateSync(Buffer.alloc(6))), stueck('IEND', Buffer.alloc(0)), Buffer.from('<script>')]); };
it('entfernt aus PNG Texte und Angehängtes und prüft die Maße', () => {
  const { typ, inhalt } = pruefeDatei(png());
  assert.equal(typ, 'image/png'); assert.ok(!/Musterstadt|script/.test(inhalt.toString('latin1')));
  nein(png(100_000), /Bildpunkte/);
  const kaputt = png(); kaputt[20]! ^= 1; nein(kaputt, /beschädigt/); nein(png().subarray(0, 30), /beschädigt/);
});
it('macht aus jedem Dateinamen einen harmlosen', () => {
  const faelle: [string, string][] = [['../../etc/passwd', 'passwd.pdf'], ['C:\\x\\Rechnung.exe', 'Rechnung.pdf'], ['a\u202Egpj.exe', 'agpj.pdf'], ['', 'Datei.pdf'], ['...', 'Datei.pdf'], ['x\r\nSet-Cookie: a.pdf', 'xSet-Cookie_ a.pdf'], ['"><img>.pdf', '___img_.pdf'], ['ü'.repeat(300), `${'ü'.repeat(80)}.pdf`]];
  for (const [roh, soll] of faelle) assert.equal(dateiName(roh, 'application/pdf'), soll);
});
