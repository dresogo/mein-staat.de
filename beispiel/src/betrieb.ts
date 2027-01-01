/** `echt` setzt nur der Server in webapp/. Dann gibt es keine Knöpfe, die ohne Anmeldung in ein anderes Konto führen, und Dateien, Ausweis, Zahlung und Video laufen über den Server.
 * `dienste`: was angeschlossen ist. Bei `test` ist die Gegenstelle nachgestellt, und die Seite sagt das auch. */
export type Art = 'test' | 'echt';
export const BETRIEB: { echt: boolean; dienste: { ausweis?: Art; zahlung?: Art; video?: Art } } = { echt: false, dienste: {} };
