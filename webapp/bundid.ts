// Anmeldung und Nachweis über die BundID (SAML 2.0). Die PIN und der Ausweis bleiben dort, hier kommt nur die unterschriebene Antwort an.
// Ablauf: beginne → Browser geht zur BundID → sie schickt ihn mit der Antwort zurück → pruefe → hole. Das Letzte gelingt nur dem Browser, der angefangen hat.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { SAML, SamlStatusError, ValidateInResponseTo, type CacheProvider, type SamlConfig } from '@node-saml/node-saml';
import type { Schluesselpaar } from './zertifikat.ts';

export interface BundidZugang {
  art: 'test' | 'echt';
  anmeldung: string;       // Adresse, zu der der Browser geht
  gegenueber: string;      // Kennung der BundID (entityID)
  zertifikat: string;      // damit unterschreibt die BundID
  kennung: string;         // Kennung dieser Webapp
  name: string; dienst: string; // stehen auf der Anmeldeseite der BundID
  schluessel: Schluesselpaar;
}
/** Was die BundID bestätigt hat. Fehlende Angaben wurden nicht angefragt. */
export interface Ausgewiesen { hash: Buffer; stufe: number; vorname: string; name: string; geboren: string; strasse: string; plz: string; ort: string }
/** `anmelden`, `verbinden` oder der Vorgang, für den jemand den Ausweis zeigt. */
export interface Anlass { zweck: string; wo: string }

const OFFEN = { dauer: 10 * 60_000, hoechstens: 5_000 };
const OID = { vorname: '2.5.4.42', name: '2.5.4.4', geboren: '1.2.40.0.10.2.1.1.55', strasse: '2.5.4.16', plz: '2.5.4.17', ort: '2.5.4.7', kennzeichen: '1.3.6.1.4.1.25484.494450.3' } as const;
type Angabe = keyof typeof OID;
const istBefragung = (zweck: string) => zweck.startsWith('bf-');
/** Nur was der Zweck braucht. Für Befragungen also kein Name und keine Straße. */
export const angaben = (zweck: string): Angabe[] => (istBefragung(zweck) ? ['kennzeichen', 'geboren', 'ort'] : ['kennzeichen', 'vorname', 'name', 'geboren', 'strasse', 'plz', 'ort']);
/** Anmelden geht ab „substantiell“, etwa mit ELSTER. Wo der Ausweis verlangt ist, zählt nur „hoch“. */
export const mindestens = (zweck: string): 3 | 4 => (zweck === 'anmelden' || zweck === 'verbinden' ? 3 : 4);
const abdruck = (t: string): Buffer => createHash('sha256').update(t).digest();
export const kennzeichenHash = (k: string): Buffer => abdruck(`bundid:${k}`);

interface Offen extends Anlass { browser: Buffer; seit: number }
export class Bundid {
  readonly zugang: BundidZugang;
  // ponytail: im Speicher, mit einem zweiten Server gehören diese beiden Listen in die Datenbank.
  private offen = new Map<string, Offen>();
  private fertig = new Map<string, Offen & { wer: Ausgewiesen }>();
  constructor(zugang: BundidZugang) { this.zugang = zugang; }

  private saml(adresse: string, mehr: Partial<SamlConfig> = {}): SAML {
    const z = this.zugang;
    const merker: CacheProvider = {
      saveAsync: async (_, wert) => ({ value: wert, createdAt: Date.now() }),
      getAsync: async (id) => { const o = this.offen.get(id); return o && o.seit > Date.now() - OFFEN.dauer ? new Date(o.seit).toISOString() : null; },
      removeAsync: async () => null, consumeAsync: async (id) => (this.offen.has(id) ? id : null), // gelöscht wird in pruefe
    };
    return new SAML({
      callbackUrl: `${adresse}/bundid/antwort`, issuer: z.kennung, audience: z.kennung, idpIssuer: z.gegenueber, idpCert: z.zertifikat, entryPoint: z.anmeldung,
      privateKey: z.schluessel.privat, decryptionPvk: z.schluessel.privat, signatureAlgorithm: 'sha256', digestAlgorithm: 'sha256',
      // Unterschrieben sein muss die ganze Antwort oder die Angaben darin. Ohne eine gültige Unterschrift lehnt die Bibliothek ab.
      wantAuthnResponseSigned: false, wantAssertionsSigned: false,
      validateInResponseTo: ValidateInResponseTo.always, requestIdExpirationPeriodMs: OFFEN.dauer, maxAssertionAgeMs: OFFEN.dauer, acceptedClockSkewMs: 30_000, cacheProvider: merker,
      identifierFormat: 'urn:oasis:names:tc:SAML:2.0:nameid-format:transient', racComparison: 'minimum', ...mehr,
    });
  }

  /** Liefert die Adresse bei der BundID. `browser` ist ein Zufallswert, den nur dieser Browser als Cookie hat. */
  async beginne(adresse: string, browser: string, anlass: Anlass): Promise<string> {
    const jetzt = Date.now();
    for (const liste of [this.offen, this.fertig]) for (const [id, o] of liste) { if (o.seit > jetzt - OFFEN.dauer && liste.size < OFFEN.hoechstens) break; liste.delete(id); } // die ältesten stehen vorn
    const id = `_${randomBytes(20).toString('hex')}`;
    this.offen.set(id, { zweck: anlass.zweck, wo: anlass.wo, browser: abdruck(browser), seit: jetzt });
    const stufe = mindestens(anlass.zweck);
    const wege = stufe === 4 ? ['eID', 'eIDAS'] : ['eID', 'eIDAS', 'Elster'];
    return this.saml(adresse, {
      generateUniqueId: () => id, authnContext: [`STORK-QAA-Level-${stufe}`], forceAuthn: stufe === 4,
      samlAuthnRequestExtensions: { 'akdb:AuthenticationRequest': {
        '@xmlns:akdb': 'https://www.akdb.de/request/2018/09', '@Version': '2',
        'akdb:AuthnMethods': Object.fromEntries(wege.map((w) => [`akdb:${w}`, { 'akdb:Enabled': 'true' }])),
        'akdb:RequestedAttributes': { 'akdb:RequestedAttribute': angaben(anlass.zweck).map((a) => ({ '@Name': `urn:oid:${OID[a]}`, '@RequiredAttribute': 'true' })) },
        'akdb:DisplayInformation': { 'classic-ui:Version': { '@xmlns:classic-ui': 'https://www.akdb.de/request/2018/09/classic-ui/v1', 'classic-ui:OrganizationDisplayName': this.zugang.name, 'classic-ui:OnlineServiceId': this.zugang.dienst } },
      } },
    }).getAuthorizeUrlAsync('', {});
  }

  /** Prüft Unterschrift, Empfänger, Frist und ob die Antwort zu einer offenen Anfrage gehört. Jede Anfrage gilt einmal. */
  async pruefe(adresse: string, antwort: string): Promise<{ marke: string } | { fehler: 'abgebrochen' | 'ungueltig' | 'stufe' | 'angaben' }> {
    // Entitäten und Kommentare kommen in echten Antworten nicht vor, waren aber schon öfter der Weg an einer Unterschrift vorbei.
    if (Buffer.from(antwort, 'base64').includes('<!')) return { fehler: 'ungueltig' };
    let profil: Awaited<ReturnType<SAML['validatePostResponseAsync']>>['profile'];
    try { ({ profile: profil } = await this.saml(adresse).validatePostResponseAsync({ SAMLResponse: antwort })); } catch (f) { return { fehler: f instanceof SamlStatusError ? 'abgebrochen' : 'ungueltig' }; }
    const o = this.offen.get(profil?.inResponseTo as string);
    if (!profil || !o || !this.offen.delete(profil.inResponseTo as string)) return { fehler: 'ungueltig' };
    // Die Stufe steht in der unterschriebenen Antwort. Ob die BundID unsere Mindeststufe beachtet hat, wird nicht vorausgesetzt.
    const klasse = (profil.getAssertion?.() as { Assertion?: { AuthnStatement?: { AuthnContext?: { AuthnContextClassRef?: ({ _?: string } | string)[] }[] }[] } } | undefined)?.Assertion?.AuthnStatement?.[0]?.AuthnContext?.[0]?.AuthnContextClassRef?.[0];
    const stufe = Number(/^STORK-QAA-Level-([134])$/.exec((typeof klasse === 'string' ? klasse : klasse?._ ?? '').trim())?.[1] ?? 0);
    if (stufe < mindestens(o.zweck)) return { fehler: 'stufe' };
    const alle = (profil['attributes'] ?? {}) as Record<string, unknown>;
    const lies = (a: Angabe): string => { const w = alle[`urn:oid:${OID[a]}`]; return typeof w === 'string' ? w.trim().slice(0, 120) : ''; };
    if (angaben(o.zweck).some((a) => !lies(a)) || !/^\d{4}-\d\d-\d\d$/.test(lies('geboren'))) return { fehler: 'angaben' };
    const marke = randomBytes(32).toString('base64url');
    const gefragt = (a: Angabe) => (angaben(o.zweck).includes(a) ? lies(a) : '');
    this.fertig.set(marke, { ...o, seit: Date.now(), wer: { hash: kennzeichenHash(lies('kennzeichen')), stufe, vorname: gefragt('vorname'), name: gefragt('name'), geboren: gefragt('geboren'), strasse: gefragt('strasse'), plz: gefragt('plz'), ort: gefragt('ort') } });
    return { marke };
  }

  /** Gibt das Ergebnis einmal heraus, und nur an den Browser, der angefangen hat. Sonst könnte jemand anderen die eigene Anmeldung unterschieben. */
  hole(marke: string, browser: string): (Anlass & { wer: Ausgewiesen }) | undefined {
    const f = this.fertig.get(marke);
    if (!f || f.seit < Date.now() - OFFEN.dauer || !timingSafeEqual(f.browser, abdruck(browser))) return undefined;
    this.fertig.delete(marke);
    return { zweck: f.zweck, wo: f.wo, wer: f.wer };
  }

  /** Damit wird die Webapp bei der BundID angemeldet. Enthält nur Öffentliches. */
  metadaten(adresse: string): string { const c = this.zugang.schluessel.zertifikat; return this.saml(adresse).generateServiceProviderMetadata(c, c); }
}
