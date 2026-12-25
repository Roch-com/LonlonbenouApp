/**
 * Rendre l'historique à qui a perdu sa clé.
 *
 * Le téléphone qui sait encore lire transmet les clés **du couple** d'avant,
 * jamais sa propre clé privée. Elles partent scellées avec la clé en vigueur :
 * seul l'autre peut les ouvrir.
 */
import { decoderBase64, encoderBase64, LONGUEUR_CLE } from '../privacy/coffre';
import { ouvrirMessageDuMoment, scellerMessage } from './boutEnBout';

export function scellerLesClesRendues(
  cle: Uint8Array,
  nonce: Uint8Array,
  rendues: readonly Uint8Array[],
): string {
  return scellerMessage(cle, nonce, JSON.stringify(rendues.map(encoderBase64)));
}

/**
 * `cles` : celle en vigueur, puis celles d'avant. L'autre a pu changer la sienne
 * depuis. Rend une liste vide si rien n'ouvre l'enveloppe.
 */
export function ouvrirLesClesRendues(
  cles: readonly Uint8Array[],
  enveloppe: string,
): Uint8Array[] {
  for (const cle of cles) {
    try {
      const lues = JSON.parse(ouvrirMessageDuMoment(cle, enveloppe)) as string[];
      return lues.map(decoderBase64).filter((k) => k.length === LONGUEUR_CLE);
    } catch {
      // La suivante, peut-être.
    }
  }
  return [];
}
