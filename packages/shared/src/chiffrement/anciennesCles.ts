/**
 * Continuer à lire ce qui a été scellé avec une clé précédente.
 *
 * Quand l'autre repart avec une clé neuve, la clé du couple change. Les
 * précédentes se rattachent à la clé en vigueur, et l'ouverture les essaie
 * après elle. Tous les modules en profitent sans avoir à le savoir.
 *
 * **Pour lire seulement** : rien n'est jamais scellé avec une ancienne clé.
 */
const PRECEDENTES = new WeakMap<Uint8Array, () => readonly Uint8Array[]>();

/** `precedentes` n'est appelée que si la clé en vigueur ne suffit pas. */
export function rattacherLesPrecedentes(
  cle: Uint8Array,
  precedentes: () => readonly Uint8Array[],
): void {
  PRECEDENTES.set(cle, precedentes);
}

/** Toutes les clés d'avant que ce téléphone connaît. */
export const precedentesDe = (cle: Uint8Array): readonly Uint8Array[] =>
  PRECEDENTES.get(cle)?.() ?? [];

/** Essaie la clé en vigueur, puis les précédentes. Lève si aucune n'ouvre. */
export function avecLesPrecedentes<T>(
  cle: Uint8Array,
  ouvrir: (cle: Uint8Array) => T,
): T {
  try {
    return ouvrir(cle);
  } catch (erreur) {
    for (const ancienne of precedentesDe(cle)) {
      try {
        return ouvrir(ancienne);
      } catch {
        // La suivante, peut-être.
      }
    }
    throw erreur;
  }
}
