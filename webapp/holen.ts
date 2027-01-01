// Ruft einen angeschlossenen Dienst auf. Die Adresse kommt immer aus den Einstellungen, nie aus einer Eingabe.
const HOECHSTENS = { antwort: 64 * 1024, dauer: 6_000 };
export class Dienstfehler extends Error { status: number; constructor(status: number) { super(`Der Dienst antwortet nicht wie erwartet (${status || 'keine Verbindung'}).`); this.status = status; } }

export async function hole(adresse: string, o: { methode?: 'GET' | 'POST' | 'DELETE'; kopf?: Record<string, string>; json?: unknown; formular?: Record<string, string> } = {}): Promise<Record<string, unknown>> {
  let r: Response;
  try {
    r = await fetch(adresse, {
      method: o.methode ?? 'GET', redirect: 'error', signal: AbortSignal.timeout(HOECHSTENS.dauer), // eine Umleitung könnte ins eigene Netz führen
      headers: { accept: 'application/json', ...(o.json === undefined ? {} : { 'content-type': 'application/json' }), ...o.kopf },
      ...(o.json !== undefined ? { body: JSON.stringify(o.json) } : o.formular ? { body: new URLSearchParams(o.formular) } : {}),
    });
    const teile: Uint8Array[] = []; let n = 0;
    for await (const t of (r.body ?? []) as AsyncIterable<Uint8Array>) { if ((n += t.length) > HOECHSTENS.antwort) throw new Error('zu lang'); teile.push(t); }
    if (!r.ok) throw new Dienstfehler(r.status);
    const text = Buffer.concat(teile).toString('utf8');
    const d: unknown = text ? JSON.parse(text) : {};
    if (!d || typeof d !== 'object') throw new Error('kein Objekt');
    return d as Record<string, unknown>;
  } catch (f) { throw f instanceof Dienstfehler ? f : new Dienstfehler(0); }
}
