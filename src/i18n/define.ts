/**
 * Defines one group of texts in both languages. The Sinhala texts must have
 * exactly the same keys (and function signatures) as the English ones, so a
 * missing translation is a type error.
 *
 *   export const crops = messages({ title: "Crops" })({ title: "බෝග" });
 */
export function messages<T>(en: T) {
  return (si: T) => ({ en, si });
}
