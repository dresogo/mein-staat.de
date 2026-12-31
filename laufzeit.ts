// Lässt den Webserver nur mit einer Node.js-Version starten, für die es Sicherheitsupdates gibt.
// Untergrenzen: https://nodejs.org/en/blog/vulnerability/december-2026-security-releases
// Nach jedem Sicherheitsupdate von Node.js hier erhöhen.
export const NODE = { 22: 24, 24: 24, 26: 15 } as Record<number, number>;

export function zuAlt(version: string): string | undefined {
  const [haupt = 0, neben = 0] = version.replace(/^v/, '').split('.').map(Number);
  const noetig = NODE[haupt];
  if (noetig !== undefined && neben >= noetig) return undefined;
  if (haupt > Math.max(...Object.keys(NODE).map(Number))) return undefined;
  return `Node.js ${version} hat bekannte Sicherheitslücken oder wird nicht mehr gepflegt. Nötig ist mindestens ${Object.entries(NODE).map(([h, n]) => `${h}.${n}`).join(' oder ')}.`;
}
