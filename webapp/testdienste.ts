// Nachgestellte Gegenstellen für den Testbetrieb: BundID, Bezahldienst und Videodienst. Sie sprechen dieselben Protokolle wie die echten,
// laufen aber nur auf diesem Rechner und kennen nur erfundene Personen. Nach PIN oder Bankdaten fragen sie nie.
import { createCipheriv, createHash, createPublicKey, constants, publicEncrypt, randomBytes, sign, verify, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { extname } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { html, Html } from '../beispiel/src/html.ts';
import { hinweis, kopf } from '../beispiel/src/seiten.ts';
import { IMMER, TYP, rumpf } from '../server.ts';
import { kennzeichenHash, type BundidZugang } from './bundid.ts';
import { verbinde } from './datenbank.ts';
import type { Zugang } from './postgres.ts';
import { rahmen } from './seiten.ts';
import type { ZahlungZugang } from './zahlung.ts';
import type { VideoZugang } from './video.ts';
import { stelleAus } from './zertifikat.ts';

interface Testperson { kennzeichen: string; vorname: string; name: string; geboren: string; strasse: string; plz: string; ort: string; stufe: 1 | 3 | 4; womit: string }
const ausweis = { plz: '12345', ort: 'Musterstadt', stufe: 4 as const, womit: 'mit dem Online-Ausweis' };
/** Die ersten vier gehören zu den Beispielkonten p1 bis p4. In Ausweisen stehen Namen oft in Großbuchstaben. */
export const TESTPERSONEN: Testperson[] = [
  { kennzeichen: 'TEST-kim', vorname: 'KIM', name: 'BEISPIEL', geboren: '1991-05-12', strasse: 'Gartenstraße 5', ...ausweis },
  { kennzeichen: 'TEST-mina', vorname: 'MINA', name: 'MUSTERKIND', geboren: '1987-03-03', strasse: 'Bahnhofstraße 12', ...ausweis },
  { kennzeichen: 'TEST-sascha', vorname: 'SASCHA', name: 'UMZUGSKISTE', geboren: '1979-08-21', strasse: 'Lindenstraße 8', ...ausweis, stufe: 3, womit: 'mit einem ELSTER-Zertifikat' },
  { kennzeichen: 'TEST-toni', vorname: 'TONI', name: 'BEISPIEL', geboren: '1988-05-14', strasse: 'Musterweg 3', ...ausweis, stufe: 1, womit: 'nur mit Benutzername und Passwort' },
  { kennzeichen: 'TEST-robin', vorname: 'ROBIN', name: 'NEULAND', geboren: '1999-11-02', strasse: 'Seeweg 1', ...ausweis, plz: '12399', ort: 'Nachbarstadt' },
];

/* ---------- BundID ---------- */
const P = 'urn:oasis:names:tc:SAML:2.0:protocol', A = 'urn:oasis:names:tc:SAML:2.0:assertion', DS = 'http://www.w3.org/2000/09/xmldsig#', XENC = 'http://www.w3.org/2001/04/xmlenc#';
const x = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Unterschreibt ein Element. Es ist schon in der Form geschrieben, die „Exclusive XML Canonicalization“ verlangt, deshalb genügt der Text. */
export function unterschreibe(xml: string, id: string, privat: string, sha = 'sha256'): string {
  const info = `<ds:SignedInfo xmlns:ds="${DS}"><ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"></ds:CanonicalizationMethod><ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-${sha}"></ds:SignatureMethod><ds:Reference URI="#${id}"><ds:Transforms><ds:Transform Algorithm="${DS}enveloped-signature"></ds:Transform><ds:Transform Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"></ds:Transform></ds:Transforms><ds:DigestMethod Algorithm="${XENC}${sha}"></ds:DigestMethod><ds:DigestValue>${createHash(sha).update(xml).digest('base64')}</ds:DigestValue></ds:Reference></ds:SignedInfo>`;
  const sig = `<ds:Signature xmlns:ds="${DS}">${info.replace(` xmlns:ds="${DS}"`, '')}<ds:SignatureValue>${sign(sha, Buffer.from(info), privat).toString('base64')}</ds:SignatureValue></ds:Signature>`;
  return xml.replace('</saml:Issuer>', `</saml:Issuer>${sig}`);
}
function verschluesseltFuer(zertifikat: string, xml: string): string {
  const [k, iv] = [randomBytes(32), randomBytes(12)];
  const c = createCipheriv('aes-256-gcm', k, iv);
  const inhalt = Buffer.concat([iv, c.update(xml), c.final(), c.getAuthTag()]).toString('base64');
  const schluessel = publicEncrypt({ key: createPublicKey(zertifikat), padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha1' }, k).toString('base64'); // so schreibt es das Verfahren rsa-oaep-mgf1p vor
  return `<xenc:EncryptedData xmlns:xenc="${XENC}" Type="${XENC}Element"><xenc:EncryptionMethod Algorithm="http://www.w3.org/2009/xmlenc11#aes256-gcm"></xenc:EncryptionMethod><ds:KeyInfo xmlns:ds="${DS}"><xenc:EncryptedKey><xenc:EncryptionMethod Algorithm="${XENC}rsa-oaep-mgf1p"><ds:DigestMethod Algorithm="${DS}sha1"></ds:DigestMethod></xenc:EncryptionMethod><xenc:CipherData><xenc:CipherValue>${schluessel}</xenc:CipherValue></xenc:CipherData></xenc:EncryptedKey></ds:KeyInfo><xenc:CipherData><xenc:CipherValue>${inhalt}</xenc:CipherValue></xenc:CipherData></xenc:EncryptedData>`;
}
export interface Anfrage { id: string; empfaenger: string; kennung: string; namen: string[]; stufe: number }
/** `aendern` und `nurAngaben` brauchen nur die Prüfungen, um falsche Antworten zu bauen. */
export function bundidAntwort(a: Anfrage, p: Testperson, z: BundidZugang, privat: string, o: { aendern?: (xml: string) => string; nurAngaben?: boolean; offen?: boolean } = {}): string {
  const [jetzt, bis] = [0, 5 * 60_000].map((n) => new Date(Date.now() + n).toISOString()) as [string, string];
  const [r, s] = [0, 0].map(() => `_${randomBytes(16).toString('hex')}`) as [string, string];
  const werte: Record<string, string> = { '2.5.4.42': p.vorname, '2.5.4.4': p.name, '1.2.40.0.10.2.1.1.55': p.geboren, '2.5.4.16': p.strasse, '2.5.4.17': p.plz, '2.5.4.7': p.ort, '1.3.6.1.4.1.25484.494450.3': p.kennzeichen };
  const felder = a.namen.filter((n) => werte[n.slice(8)] !== undefined).map((n) => `<saml:Attribute Name="${x(n)}"><saml:AttributeValue>${x(werte[n.slice(8)]!)}</saml:AttributeValue></saml:Attribute>`).join('');
  let angaben = `<saml:Assertion xmlns:saml="${A}" ID="${s}" IssueInstant="${jetzt}" Version="2.0"><saml:Issuer>${x(z.gegenueber)}</saml:Issuer><saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:2.0:nameid-format:transient">${randomBytes(12).toString('hex')}</saml:NameID><saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData InResponseTo="${a.id}" NotOnOrAfter="${bis}" Recipient="${x(a.empfaenger)}"></saml:SubjectConfirmationData></saml:SubjectConfirmation></saml:Subject><saml:Conditions NotBefore="${jetzt}" NotOnOrAfter="${bis}"><saml:AudienceRestriction><saml:Audience>${x(a.kennung)}</saml:Audience></saml:AudienceRestriction></saml:Conditions><saml:AuthnStatement AuthnInstant="${jetzt}"><saml:AuthnContext><saml:AuthnContextClassRef>STORK-QAA-Level-${p.stufe}</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement><saml:AttributeStatement>${felder}</saml:AttributeStatement></saml:Assertion>`;
  if (o.nurAngaben) angaben = unterschreibe(angaben, s, privat);
  const innen = o.offen ? angaben : `<saml:EncryptedAssertion xmlns:saml="${A}">${verschluesseltFuer(z.schluessel.zertifikat, angaben)}</saml:EncryptedAssertion>`;
  const ganz = `<samlp:Response xmlns:samlp="${P}" Destination="${x(a.empfaenger)}" ID="${r}" InResponseTo="${a.id}" IssueInstant="${jetzt}" Version="2.0"><saml:Issuer xmlns:saml="${A}">${x(z.gegenueber)}</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"></samlp:StatusCode></samlp:Status>${innen}</samlp:Response>`;
  const fertig = o.nurAngaben ? ganz : unterschreibe(ganz, r, privat);
  return Buffer.from(o.aendern ? o.aendern(fertig) : fertig).toString('base64');
}
export const bundidAbbruch = (a: Anfrage, z: BundidZugang): string => Buffer.from(`<samlp:Response xmlns:samlp="${P}" ID="_${randomBytes(16).toString('hex')}" InResponseTo="${a.id}" IssueInstant="${new Date().toISOString()}" Version="2.0"><saml:Issuer xmlns:saml="${A}">${x(z.gegenueber)}</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Responder"><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:AuthnFailed"></samlp:StatusCode></samlp:StatusCode></samlp:Status></samlp:Response>`).toString('base64');

/** Liest eine Anfrage der Webapp und prüft ihre Unterschrift, wie es die BundID auch tut. */
export function liesAnfrage(adresse: string, z: BundidZugang): Anfrage {
  const roh = adresse.slice(adresse.indexOf('?') + 1);
  const q = new URLSearchParams(roh);
  const signiert = roh.split('&').filter((t) => /^(SAMLRequest|RelayState|SigAlg)=/.test(t)).join('&');
  if (!verify('sha256', Buffer.from(signiert), z.schluessel.zertifikat, Buffer.from(q.get('Signature') ?? '', 'base64'))) throw new Error('Unterschrift fehlt');
  const xml = inflateRawSync(Buffer.from(q.get('SAMLRequest') ?? '', 'base64'), { maxOutputLength: 100_000 }).toString('utf8');
  const lies = (muster: RegExp): string => (muster.exec(xml)?.[1] ?? '').replace(/&amp;/g, '&');
  return { id: lies(/<samlp:AuthnRequest[^>]* ID="([^"]+)"/), empfaenger: lies(/AssertionConsumerServiceURL="([^"]+)"/), kennung: lies(/<saml:Issuer[^>]*>([^<]+)</), stufe: Number(lies(/STORK-QAA-Level-(\d)/)), namen: [...xml.matchAll(/RequestedAttribute Name="([^"]+)"/g)].map((m) => m[1]!) };
}
const WAS: Record<string, string> = { '2.5.4.42': 'Vorname', '2.5.4.4': 'Nachname', '1.2.40.0.10.2.1.1.55': 'Geburtstag', '2.5.4.16': 'Straße', '2.5.4.17': 'Postleitzahl', '2.5.4.7': 'Wohnort', '1.3.6.1.4.1.25484.494450.3': 'ein Kennzeichen, das nur für diese Webapp gilt' };
const falsch = (titel: string, inhalt: Html): string => rahmen(titel, html`<div class="konto breite"><div class="schmal">${inhalt}</div></div>`);
function bundidSeite(a: Anfrage, z: BundidZugang, privat: string): string {
  const form = (antwort: string, t: string, klein?: string, art = 'secondary') => html`<form method="post" action="${a.empfaenger}"><input type="hidden" name="SAMLResponse" value="${antwort}"><button type="submit" class="kern-btn kern-btn--${art}"><span class="kern-label">${t}</span></button>${klein && html`<small>${klein}</small>`}</form>`;
  return falsch('Nachgestellte BundID', html`${kopf('Nachgestellte BundID', 'Das ist nicht die BundID. Diese Seite läuft auf Ihrem Rechner und stellt nur nach, was dort geschieht.')}
    ${hinweis('info', 'Bitte nichts Echtes eingeben', 'Hier wird kein Ausweis gelesen und nach keiner PIN gefragt. Bei der echten BundID halten Sie jetzt Ihren Ausweis ans Handy.')}
    <section><h2 class="kern-heading-medium">Diese Angaben gehen zurück</h2><ul class="kern-list kern-list--bullet">${a.namen.map((n) => html`<li>${WAS[n.slice(8)] ?? n}</li>`)}</ul><p class="neben">Verlangt ist mindestens das Vertrauensniveau ${a.stufe === 4 ? '„hoch“, also der Ausweis' : '„substantiell“'}.</p></section>
    <section><h2 class="kern-heading-medium">Wer soll sich ausweisen?</h2><div class="auswahl">${TESTPERSONEN.map((p) => form(bundidAntwort(a, p, z, privat), `${p.vorname} ${p.name}`, p.womit))}</div></section>
    ${form(bundidAbbruch(a, z), 'Abbrechen', undefined, 'tertiary')}`);
}

/* ---------- Bezahldienst nach XBezahldienste 1.2 ---------- */
interface Zahlung { nummer: string; betrag: number; zweck: string; zurueck: string; stand: 'INITIAL' | 'PAYED' | 'FAILED' | 'CANCELED'; anfrage: unknown }
const AUSGANG = { bezahlt: 'PAYED', gescheitert: 'FAILED', abgebrochen: 'CANCELED' } as const;
const bezahlseite = (z: Zahlung): string => falsch('Nachgestellter Bezahldienst', html`${kopf('Nachgestellter Bezahldienst', 'Hier fließt kein Geld. Diese Seite läuft auf Ihrem Rechner und stellt nur nach, was beim Bezahldienst einer Stadt geschieht.')}
  ${hinweis('info', 'Bitte nichts Echtes eingeben', 'Deshalb gibt es hier auch keine Felder für Konto oder Karte.')}
  <dl class="kern-description-list"><div class="kern-description-list-item"><dt class="kern-description-list-item__key">Betrag</dt><dd class="kern-description-list-item__value">${z.betrag.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}</dd></div><div class="kern-description-list-item"><dt class="kern-description-list-item__key">Zweck</dt><dd class="kern-description-list-item__value">${z.zweck}</dd></div></dl>
  <form class="knoepfe" method="post">${([['bezahlt', 'Zahlung nachstellen', 'primary'], ['gescheitert', 'Zahlung scheitern lassen', 'secondary'], ['abgebrochen', 'Abbrechen', 'tertiary']] as const).map(([w, t, art]) => html`<button type="submit" name="ergebnis" value="${w}" class="kern-btn kern-btn--${art}"><span class="kern-label">${t}</span></button>`)}</form>`);

/* ---------- Videodienst mit den Aufrufen von OpenTalk ---------- */
const videoseite = (da: boolean): string => falsch('Nachgestellter Videodienst', da
  ? html`${kopf('Nachgestellter Videodienst', 'Hier treffen sich später beide Seiten bei OpenTalk. Kamera und Mikrofon bleiben aus, es wird nichts übertragen.')}${hinweis('info', 'Der Raum ist offen', 'Sie können dieses Fenster schließen. Beendet wird das Gespräch in der Webapp.')}`
  : html`${kopf('Nachgestellter Videodienst', 'Diesen Raum gibt es nicht oder nicht mehr.')}`);

/* ---------- Server ---------- */
export interface Testdienste { server: Server; bundid: BundidZugang; zahlung: ZahlungZugang; zahlungen: Map<string, Zahlung>; video: VideoZugang; raeume: Map<string, { einladung: string; anfrage: unknown }> }
/** `hier`: unter welcher Adresse die Testdienste laufen. `webapp`: wohin sie zurückschicken. */
export function testdienste(hier: string, webapp: string[], dateien: Map<string, Buffer>): Testdienste {
  const aussteller = stelleAus('Nachgestellte BundID');
  const bundid: BundidZugang = { art: 'test', anmeldung: `${hier}/bundid`, gegenueber: `${hier}/idp`, zertifikat: aussteller.zertifikat, kennung: `${webapp[0]}/bundid/metadaten`, name: 'mein-staat.de', dienst: 'mein-staat', schluessel: stelleAus('mein-staat.de im Testbetrieb') };
  const zahlungen = new Map<string, Zahlung>();
  const zahlung: ZahlungZugang = { art: 'test', adresse: `${hier}/zahlung`, absender: 'mein-staat', stelle: 'musterstadt', kopf: { 'x-api-key': randomBytes(16).toString('hex') }, seiten: [hier] };
  const raeume: Testdienste['raeume'] = new Map();
  const video: VideoZugang = { art: 'test', steuerung: `${hier}/video/steuerung`, seite: `${hier}/video`, token: `${hier}/video/token`, client: 'mein-staat', konto: 'webapp', passwort: randomBytes(16).toString('hex') };
  const videotoken = randomBytes(24).toString('hex');
  const auskunft = (z: Zahlung) => ({ transactionId: z.nummer, transactionUrl: `${hier}/zahlung/paymenttransaction/mein-staat/musterstadt/${z.nummer}`, transactionRedirectUrl: `${hier}/zahlung/seite/${z.nummer}`, transactionTimestamp: new Date().toISOString(), status: z.stand });
  const KOPF = { ...IMMER, 'content-security-policy': IMMER['content-security-policy'].replace("form-action 'self'", `form-action 'self' ${webapp.join(' ')}`), 'cache-control': 'no-store' };
  const server = createServer({ maxHeaderSize: 32_768, requestTimeout: 10_000, headersTimeout: 10_000 }, (anfrage, antwort) => {
    const zeige = (status: number, t: string, typ = TYP['.html']!) => antwort.writeHead(status, { ...KOPF, 'content-type': typ }).end(t);
    if (anfrage.headers.host !== new URL(hier).host) return void zeige(421, 'Unbekannte Adresse', 'text/plain; charset=utf-8');
    const json = (status: number, d: unknown) => antwort.writeHead(status, { ...KOPF, 'content-type': 'application/json' }).end(JSON.stringify(d));
    const url = anfrage.url ?? '/';
    const pfad = url.split('?')[0]!;
    const datei = dateien.get(pfad);
    if (datei && anfrage.method === 'GET') return void antwort.writeHead(200, { ...KOPF, 'content-type': TYP[extname(pfad)] ?? 'application/octet-stream' }).end(datei);
    if (pfad === '/') return void antwort.writeHead(303, { ...KOPF, location: webapp[0]! }).end();
    if (pfad === '/bundid' && anfrage.method === 'GET') {
      let a: Anfrage;
      try { a = liesAnfrage(url, bundid); if (!webapp.some((w) => a.empfaenger === `${w}/bundid/antwort`)) throw new Error('fremder Empfänger'); } catch { return void zeige(400, falsch('Ungültige Anfrage', kopf('Diese Anfrage ist ungültig', 'Sie trägt keine gültige Unterschrift der Webapp.'))); }
      return void zeige(200, bundidSeite(a, bundid, aussteller.privat));
    }
    (async () => {
      const roh = anfrage.method === 'POST' ? await rumpf(anfrage, 20_000) ?? '' : '';
      if (pfad.startsWith('/zahlung/paymenttransaction/')) {
        const [absender, stelle, nummer] = pfad.split('/').slice(3);
        if (anfrage.headers['x-api-key'] !== zahlung.kopf['x-api-key'] || !anfrage.headers['x-xbezahldienste-version']) return json(403, {});
        if (absender !== zahlung.absender || stelle !== zahlung.stelle) return json(404, {});
        if (anfrage.method === 'POST' && nummer === undefined) {
          const d = JSON.parse(roh) as { requestId: string; currency: string; grossAmount: number; purpose: string; redirectUrl: string; items: unknown[] };
          if (!/^[\w-]{1,36}$/.test(d.requestId) || d.currency !== 'EUR' || !(d.grossAmount > 0) || !/^[\w\s-]{1,27}$/.test(d.purpose) || !d.items.length || !webapp.includes(new URL(d.redirectUrl).origin)) return json(400, {});
          const z: Zahlung = { nummer: randomBytes(12).toString('hex'), betrag: d.grossAmount, zweck: d.purpose, zurueck: d.redirectUrl, stand: 'INITIAL', anfrage: d };
          zahlungen.set(z.nummer, z);
          return json(201, { paymentInformation: auskunft(z) });
        }
        const z = zahlungen.get(nummer ?? '');
        return z && anfrage.method === 'GET' ? json(200, { paymentInformation: auskunft(z), paymentRequest: z.anfrage }) : json(404, {});
      }
      const z = zahlungen.get(/^\/zahlung\/seite\/(\w+)$/.exec(pfad)?.[1] ?? '');
      if (z && anfrage.method === 'GET') return z.stand === 'INITIAL' ? zeige(200, bezahlseite(z)) : antwort.writeHead(303, { ...KOPF, location: z.zurueck }).end();
      if (z && anfrage.headers.origin === hier) {
        const e = new URLSearchParams(roh).get('ergebnis') ?? '';
        if (z.stand === 'INITIAL' && Object.hasOwn(AUSGANG, e)) z.stand = AUSGANG[e as keyof typeof AUSGANG];
        return antwort.writeHead(303, { ...KOPF, location: z.zurueck }).end();
      }
      if (pfad === '/video/token' && anfrage.method === 'POST') { const f = new URLSearchParams(roh); return f.get('username') === video.konto && f.get('password') === video.passwort && f.get('grant_type') === 'password' ? json(200, { access_token: videotoken }) : json(401, {}); }
      if (pfad === '/video/steuerung/v1/auth/login' && anfrage.method === 'POST') return json((JSON.parse(roh) as { id_token: string }).id_token === videotoken ? 200 : 401, {});
      if (pfad.startsWith('/video/steuerung/v1/rooms')) {
        if (anfrage.headers.authorization !== `Bearer ${videotoken}`) return json(401, {});
        const [id, was] = pfad.split('/').slice(5);
        if (anfrage.method === 'POST' && !id) { const neu = randomUUID(); raeume.set(neu, { einladung: '', anfrage: JSON.parse(roh) }); return json(201, { id: neu }); }
        const r = raeume.get(id ?? '');
        if (!r) return json(404, {});
        if (anfrage.method === 'POST' && was === 'invites') { r.einladung = randomUUID(); return json(201, { invite_code: r.einladung }); }
        if (anfrage.method === 'DELETE' && !was) { raeume.delete(id!); return antwort.writeHead(204).end(); }
        return json(405, {});
      }
      const code = /^\/video\/invite\/([\w-]+)$/.exec(pfad)?.[1];
      if (code && anfrage.method === 'GET') { const da = [...raeume.values()].some((r) => r.einladung === code); return zeige(da ? 200 : 404, videoseite(da)); }
      return zeige(404, 'Nicht gefunden', 'text/plain; charset=utf-8');
    })().catch(() => { if (!antwort.headersSent) json(400, {}); });
  });
  return { server, bundid, zahlung, zahlungen, video, raeume };
}
/** Verbindet die erfundenen Konten mit ihren nachgestellten Ausweisen, damit sie sich gleich anmelden können. Toni und neue Personen bleiben unverbunden. */
export async function verknuepfe(z: Zugang): Promise<void> {
  const sql = verbinde(z, 'besitzer', 'mein_staat', 1);
  try {
    for (const p of TESTPERSONEN.slice(0, 3)) await sql`insert into bundid_konten (hash, konto) select ${kennzeichenHash(p.kennzeichen)}, id from konten where kennung = ${p.kennzeichen.slice('TEST-'.length)} and rolle is null on conflict do nothing`;
  } finally { await sql.end(); }
}
