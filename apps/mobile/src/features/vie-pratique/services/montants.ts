import type { Devise } from '@lonlonbenu/shared';

/**
 * Une somme tapée à la main, en unités mineures. « 250 000 » et « 12,50 » se
 * lisent ; zéro, un négatif ou du texte rendent `undefined`.
 */
export function lireMontant(saisie: string, devise: Devise): number | undefined {
  const propre = saisie.replace(/\s/g, '').replace(',', '.');
  if (!propre) return undefined;
  const valeur = Math.round(Number(propre) * 10 ** devise.decimales);
  return Number.isSafeInteger(valeur) && valeur > 0 ? valeur : undefined;
}

/** L'inverse, pour préremplir un champ. */
export function montantEnSaisie(montant: number, devise: Devise): string {
  return (montant / 10 ** devise.decimales)
    .toFixed(devise.decimales)
    .replace('.', ',');
}
