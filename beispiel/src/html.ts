// Kleine Vorlagen-Hilfe: Jeder eingesetzte Wert wird maskiert, nur fertige Vorlagen bleiben HTML.
export class Html { readonly text: string; constructor(text: string) { this.text = text; } }
type Wert = string | number | Html | false | null | undefined | Wert[];

const ZEICHEN: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const zeige = (w: Wert): string => {
  if (w === false || w === null || w === undefined) return '';
  if (Array.isArray(w)) return w.map(zeige).join('');
  return w instanceof Html ? w.text : String(w).replace(/[&<>"']/g, (z) => ZEICHEN[z] ?? z);
};

// Browser mit „Trusted Types“ nehmen HTML nur noch von hier an, jede andere Stelle blockieren sie.
type Regel = { createHTML(t: string): string };
const regel = (globalThis as { trustedTypes?: { createPolicy(name: string, r: Regel): Regel } }).trustedTypes?.createPolicy('mein-staat', { createHTML: (t) => t });
export const setze = (wohin: Element, h: Html): void => { wohin.innerHTML = regel ? regel.createHTML(h.text) : h.text; };

export const html = (teile: TemplateStringsArray, ...werte: Wert[]): Html =>
  new Html(teile.reduce((s, t, i) => s + zeige(werte[i - 1]) + t));
