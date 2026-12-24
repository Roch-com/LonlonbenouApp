/**
 * Pôle ⑥ — le profil : un portrait, un prénom, un anniversaire, un mot.
 *
 * Symétrique par construction : chacun ne modifie que le sien, et les deux
 * lisent l'un et l'autre dans les mêmes conditions.
 *
 * Le portrait tient en base, comme les notes vocales : réduit à 512 pixels, il
 * pèse moins qu'une minute de voix, et il n'y en a que deux par couple.
 */
import { LONGUEUR_NONCE } from '../privacy/coffre';
import { imageEnBase64, scellerOctets, ouvrirOctets } from '../memoire/photos';

/** Côté du portrait, en pixels. Il est toujours carré. */
export const COTE_PORTRAIT = 512;

/** Côté de la photo du couple : elle occupe toute la largeur de l'écran. */
export const COTE_COUVERTURE = 1080;

/** Longueur maximale de l'enveloppe. Rappelée dans la migration 023. */
export const POIDS_MAX_PORTRAIT = 400_000;

export const LONGUEUR_MAX_PRENOM = 40;
export const LONGUEUR_MAX_MOT = 120;

/** Un court texte scellé : de quoi porter `LONGUEUR_MAX_MOT`, pas une lettre. */
export const POIDS_MAX_TEXTE_PROFIL = 2_000;

/** Un prénom propre, ou `undefined` s'il n'en reste rien. */
export function nettoyerPrenom(brut: string): string | undefined {
  const propre = brut.replace(/\s+/g, ' ').trim();
  return propre ? propre.slice(0, LONGUEUR_MAX_PRENOM).trim() : undefined;
}

export function initialesDuPrenom(prenom: string): string {
  // Par point de code : `[0]` couperait en deux un caractère hors du plan de base.
  return ([...prenom.trim()][0] ?? '?').toUpperCase();
}

const VALEURS = new Map(
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].map(
    (lettre, rang) => [lettre.charCodeAt(0), rang] as const,
  ),
);

/** L'inverse de `imageEnBase64`, à la même échelle : une image entière. */
export function imageDepuisBase64(texte: string): Uint8Array {
  let fin = texte.length;
  while (fin > 0 && texte[fin - 1] === '=') fin--;
  const octets = new Uint8Array(Math.floor((fin * 6) / 8));
  let accumulateur = 0;
  let bits = 0;
  for (let i = 0, j = 0; i < fin; i++) {
    const valeur = VALEURS.get(texte.charCodeAt(i));
    if (valeur === undefined) throw new Error('Base64 invalide');
    accumulateur = ((accumulateur << 6) | valeur) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      octets[j++] = (accumulateur >> bits) & 0xff;
    }
  }
  return octets;
}

/** Même forme que les autres enveloppes, `m1.<nonce>.<scellé>`. */
export function scellerPortrait(
  cle: Uint8Array,
  nonce: Uint8Array,
  image: Uint8Array,
): string {
  const scelle = scellerOctets(cle, nonce, image).subarray(LONGUEUR_NONCE);
  return `m1.${imageEnBase64(nonce)}.${imageEnBase64(scelle)}`;
}

/** Lève si la clé ne convient pas ou si l'enveloppe a été altérée. */
export function ouvrirPortrait(cle: Uint8Array, enveloppe: string): Uint8Array {
  const [prefixe, nonce, scelle] = enveloppe.split('.');
  if (prefixe !== 'm1' || !nonce || !scelle) throw new Error('Portrait illisible');
  const debut = imageDepuisBase64(nonce);
  const suite = imageDepuisBase64(scelle);
  const octets = new Uint8Array(debut.length + suite.length);
  octets.set(debut);
  octets.set(suite, debut.length);
  return ouvrirOctets(cle, octets);
}
