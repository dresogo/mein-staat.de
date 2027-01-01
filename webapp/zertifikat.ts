// Schlüssel mit selbst ausgestelltem Zertifikat, wie ihn die BundID zum Unterschreiben und Verschlüsseln verlangt. Node.js kann Zertifikate lesen, aber nicht ausstellen.
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const der = (art: number, ...teile: Buffer[]): Buffer => {
  const inhalt = Buffer.concat(teile);
  const n = inhalt.length;
  return Buffer.concat([Buffer.from(n < 128 ? [art, n] : n < 256 ? [art, 0x81, n] : [art, 0x82, n >> 8, n & 255]), inhalt]);
};
const folge = (...t: Buffer[]) => der(0x30, ...t);
const RSA_SHA256 = folge(Buffer.from('06092a864886f70d01010b', 'hex'), Buffer.from('0500', 'hex'));
const zeitpunkt = (d: Date) => der(0x18, Buffer.from(d.toISOString().replace(/[-:T]|\.\d+/g, '')));
export interface Schluesselpaar { privat: string; zertifikat: string }

export function stelleAus(name: string, jahre = 3): Schluesselpaar {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 3072 }); // ab 3.000 Bit empfiehlt es das BSI (TR-02102)
  const wer = folge(der(0x31, folge(Buffer.from('0603550403', 'hex'), der(0x0c, Buffer.from(name)))));
  const bis = new Date(); bis.setFullYear(bis.getFullYear() + jahre);
  const nummer = randomBytes(16); nummer[0] = (nummer[0]! & 0x7f) | 0x40; // positiv und ohne führende Null
  const inhalt = folge(der(0x02, nummer), RSA_SHA256, wer, folge(zeitpunkt(new Date(Date.now() - 36e5)), zeitpunkt(bis)), wer, publicKey.export({ type: 'spki', format: 'der' }));
  const fertig = folge(inhalt, RSA_SHA256, der(0x03, Buffer.from([0]), sign('sha256', inhalt, privateKey)));
  return { privat: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, zertifikat: `-----BEGIN CERTIFICATE-----\n${fertig.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n` };
}
