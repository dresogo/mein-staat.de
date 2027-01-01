// Nimmt nur PDF, JPEG und PNG an und lässt davon nur durch, was zum Anzeigen nötig ist. Alles andere ist ein Einfallstor.
import { crc32, inflateSync } from 'node:zlib';

export const DATEI = { hoechstens: 10 * 1024 * 1024, punkte: 120_000_000, seite: 30_000, entpackt: 50 * 1024 * 1024 };
export type Typ = 'application/pdf' | 'image/jpeg' | 'image/png';
export class Abgelehnt extends Error {}
const ENDUNG: Record<Typ, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

/** Der Name kommt vom Absender. Steuerzeichen und umgedrehte Schrift („gpj.exe“) fallen weg, die Endung richtet sich nach dem Inhalt. */
export function dateiName(roh: string, typ: Typ): string {
  const ohne = roh.toWellFormed().normalize('NFC').replace(/^.*[/\\]/s, '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}]/gu, '').replace(/[<>:"|?*]/g, '_').replace(/\.[^.]{0,8}$/, '').replace(/^[\s.]+|[\s.]+$/g, '');
  return `${[...ohne].slice(0, 80).join('') || 'Datei'}.${ENDUNG[typ]}`;
}

export function pruefeDatei(b: Buffer): { typ: Typ; inhalt: Buffer } {
  if (b.length > DATEI.hoechstens) throw new Abgelehnt('Die Datei ist größer als 10 MB.');
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') { pruefePdf(b); return { typ: 'application/pdf', inhalt: b }; }
  try {
    if (b.readUInt16BE(0) === 0xffd8) return { typ: 'image/jpeg', inhalt: saeubereJpeg(b) };
    if (b.subarray(0, 8).toString('latin1') === '\x89PNG\r\n\x1a\n') return { typ: 'image/png', inhalt: saeuberePng(b) };
  } catch (f) { if (f instanceof RangeError) throw new Abgelehnt('Das Bild ist beschädigt.'); throw f; }
  throw new Abgelehnt('Das ist keine PDF-, JPEG- oder PNG-Datei.');
}
const masse = (breit: number, hoch: number): void => {
  if (!breit || !hoch) throw new Abgelehnt('Das Bild ist beschädigt.');
  if (breit > DATEI.seite || hoch > DATEI.seite || breit * hoch > DATEI.punkte) throw new Abgelehnt('Das Bild hat zu viele Bildpunkte.'); // ein kleines Bild kann entpackt den Speicher füllen
};

/* ---------- Bilder: neu zusammensetzen, ohne Aufnahmeort, Kamera und angehängte Daten ---------- */
/** Liest aus den Kameradaten nur, wie herum das Bild gehört. */
function drehung(exif: Buffer): number {
  if (exif.subarray(0, 6).toString('latin1') !== 'Exif\0\0') return 1;
  const t = exif.subarray(6);
  const klein = t.subarray(0, 2).toString('latin1') === 'II';
  const [u16, u32] = [(o: number) => (klein ? t.readUInt16LE(o) : t.readUInt16BE(o)), (o: number) => (klein ? t.readUInt32LE(o) : t.readUInt32BE(o))];
  try {
    const ifd = u32(4);
    for (let i = 0; i < Math.min(u16(ifd), 200); i++) if (u16(ifd + 2 + i * 12) === 0x0112) { const w = u16(ifd + 10 + i * 12); return w >= 1 && w <= 8 ? w : 1; }
  } catch (f) { if (!(f instanceof RangeError)) throw f; }
  return 1;
}
const exifMit = (w: number): Buffer => Buffer.from(`ffe100224578696600004d4d002a00000008000101120003000000010${w.toString(16).padStart(3, '0')}000000000000`, 'hex');
function saeubereJpeg(b: Buffer): Buffer {
  const teile: Buffer[] = [b.subarray(0, 2)];
  let p = 2; let bild = false; let gedreht = 1;
  for (;;) {
    if (b.readUInt8(p) !== 0xff) throw new Abgelehnt('Das Bild ist beschädigt.');
    while (b.readUInt8(p + 1) === 0xff) p++;
    const art = b.readUInt8(p + 1);
    if (art === 0xd9) { teile.push(Buffer.from([0xff, 0xd9])); break; } // was danach kommt, gehört nicht zum Bild
    const laenge = b.readUInt16BE(p + 2);
    const ende = p + 2 + laenge;
    if (laenge < 2 || ende > b.length) throw new Abgelehnt('Das Bild ist beschädigt.');
    const stueck = b.subarray(p, ende);
    if (art >= 0xc0 && art <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(art)) { masse(b.readUInt16BE(p + 7), b.readUInt16BE(p + 5)); bild = true; }
    if (art === 0xe1 && gedreht === 1) gedreht = drehung(stueck.subarray(4));
    // Erlaubt: Bildaufbau, Tabellen, JFIF und die Farbangabe von Adobe. Alle anderen Felder fallen weg.
    if ((art >= 0xc0 && art <= 0xcf) || [0xda, 0xdb, 0xdd].includes(art) || (art === 0xe0 && stueck.subarray(4, 9).toString('latin1') === 'JFIF\0' && laenge === 16) || (art === 0xee && stueck.subarray(4, 9).toString('latin1') === 'Adobe' && laenge === 14)) teile.push(stueck);
    p = ende;
    if (art !== 0xda) continue;
    let q = p; // die Bilddaten reichen bis zur nächsten echten Marke
    for (;;) { q = b.indexOf(0xff, q); if (q < 0 || q + 1 >= b.length) throw new Abgelehnt('Das Bild ist unvollständig.'); const n = b[q + 1]!; if (n === 0 || (n >= 0xd0 && n <= 0xd7)) q += 2; else if (n === 0xff) q++; else break; }
    teile.push(b.subarray(p, q)); p = q;
  }
  if (!bild) throw new Abgelehnt('Das Bild ist beschädigt.');
  if (gedreht !== 1) teile.splice(1, 0, exifMit(gedreht));
  return Buffer.concat(teile);
}
function saeuberePng(b: Buffer): Buffer {
  const teile: Buffer[] = [b.subarray(0, 8)];
  let p = 8; let daten = false;
  for (let erstes = true; ; erstes = false) {
    const laenge = b.readUInt32BE(p);
    const art = b.subarray(p + 4, p + 8).toString('latin1');
    const ende = p + 12 + laenge;
    if (ende > b.length || crc32(b.subarray(p + 4, ende - 4)) !== b.readUInt32BE(ende - 4) || erstes !== (art === 'IHDR')) throw new Abgelehnt('Das Bild ist beschädigt.');
    if (art === 'IHDR') masse(b.readUInt32BE(p + 8), b.readUInt32BE(p + 12));
    if (art === 'IDAT') daten = true;
    if (['IHDR', 'PLTE', 'tRNS', 'gAMA', 'sRGB', 'IDAT', 'IEND'].includes(art)) teile.push(b.subarray(p, ende));
    p = ende;
    if (art === 'IEND') break;
  }
  if (!daten) throw new Abgelehnt('Das Bild ist beschädigt.');
  return Buffer.concat(teile);
}

/* ---------- PDF: nichts, was beim Öffnen etwas ausführt oder mitbringt ---------- */
const AKTIV = /\/(?:JavaScript|Launch|EmbeddedFiles?|RichMedia|XFA|SubmitForm|ImportData|GoToE|GoToR|Rendition|Movie|Sound|3D)(?![A-Za-z0-9])|\/JS\s*(?:[(<]|\d+\s+\d+\s+R)/;
const namen = (t: string): string => t.replace(/#([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))); // „/J#61vaScript“ bedeutet dasselbe
function pruefePdf(b: Buffer): void {
  const aktiv = (t: string) => { if (AKTIV.test(t)) throw new Abgelehnt('Diese PDF-Datei enthält Programme oder eingebettete Dateien. Drucken Sie sie neu als PDF und versuchen Sie es noch einmal.'); };
  const roh = b.toString('latin1');
  const text = namen(roh);
  if (/\/Encrypt\s*(?:<<|\d+\s+\d+\s+R)/.test(text)) throw new Abgelehnt('Diese PDF-Datei ist mit einem Passwort geschützt. Bitte speichern Sie sie ohne Schutz.');
  aktiv(text);
  // In gepackten Objektlisten lässt sich dasselbe verstecken. Gelesen wird bis zum Ende der Daten, auch wenn die Längenangabe lügt.
  const unklar = () => { throw new Abgelehnt('Diese PDF-Datei lässt sich nicht prüfen. Drucken Sie sie neu als PDF und versuchen Sie es noch einmal.'); };
  const LISTE = /\/ObjStm(?![A-Za-z0-9])/;
  let [entpackt, listen, stroeme] = [0, 0, 0];
  for (const m of roh.matchAll(/(?<!end)stream\r?\n/g)) {
    if (++stroeme > 20_000) unklar();
    const davor = namen(roh.slice(Math.max(0, m.index - 4_000), m.index));
    const kopf = davor.slice(Math.max(0, davor.lastIndexOf(' obj')));
    const sicher = LISTE.test(kopf);
    if (sicher) listen++;
    if (!sicher && !/\/First\s+\d/.test(davor)) continue; // ohne /First lässt sich keine Liste lesen, auch wenn ihr Name fehlt
    if (sicher && !/\/Filter/.test(kopf)) continue; // ungepackt steht alles schon im Text
    if (sicher && (!/\/Filter\s*(?:\/Fl(?:ateDecode)?(?![A-Za-z0-9])|\[\s*\/Fl(?:ateDecode)?\s*\])/.test(kopf) || /\/Predictor\s*(?!1\b)\d/.test(kopf) || /\/DecodeParms\s*\d/.test(kopf))) unklar();
    try {
      const klar = inflateSync(b.subarray(m.index + m[0].length), { maxOutputLength: DATEI.entpackt - entpackt });
      entpackt += klar.length;
      aktiv(namen(klar.toString('latin1')));
    } catch (f) { if (f instanceof Abgelehnt) throw f; if (sicher || (f as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') unklar(); }
  }
  if (listen !== [...text.matchAll(/\/ObjStm(?![A-Za-z0-9])/g)].length) unklar();
}
