// Kleine Vorlagen-Hilfe: Jeder eingesetzte Wert wird maskiert, nur fertige Vorlagen bleiben HTML.
export class Html { readonly text: string; constructor(text: string) { this.text = text; } }
type Wert = string | number | Html | false | null | undefined | Wert[];

const ZEICHEN: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const zeige = (w: Wert): string => {
  if (w === false || w === null || w === undefined) return '';
  if (Array.isArray(w)) return w.map(zeige).join('');
  return w instanceof Html ? w.text : String(w).replace(/[&<>"']/g, (z) => ZEICHEN[z] ?? z);
};
export const html = (teile: TemplateStringsArray, ...werte: Wert[]): Html =>
  new Html(teile.reduce((s, t, i) => s + zeige(werte[i - 1]) + t));
