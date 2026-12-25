/**
 * La clé des messages, scellée par un code pour changer de téléphone.
 *
 * Le code est **tiré au hasard, jamais choisi** : 20 caractères d'un alphabet
 * de 26, soit 94 bits. Le serveur garde l'enveloppe, et qui la volerait
 * pourrait essayer des codes sans limite ; un code inventé, ou un PIN, y
 * céderait en quelques minutes. À cette longueur, une dérivation lente
 * n'ajouterait que de l'attente sur le téléphone.
 *
 * Le code n'est envoyé nulle part et ne se retrouve pas.
 */
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { ALPHABET_CODE, normaliserCode } from '../onboarding/invitation';
import { decoderBase64, ouvrir, sceller } from '../privacy/coffre';
import { paireDepuisAlea, type PaireDeClesE2E } from './boutEnBout';

export const LONGUEUR_CODE_SECOURS = 20;
export const ALEA_CODE_SECOURS = LONGUEUR_CODE_SECOURS * 2;

const CONTEXTE = 'lonlonbenu/secours/v1';

/** Deux octets par caractère : le reste de la division ne favorise personne. */
export function codeSecoursDepuisAlea(octets: Uint8Array): string {
  if (octets.length < ALEA_CODE_SECOURS) {
    throw new Error(`${ALEA_CODE_SECOURS} octets d’aléa attendus`);
  }
  return Array.from({ length: LONGUEUR_CODE_SECOURS }, (_, i) => {
    const tirage = octets[2 * i]! * 256 + octets[2 * i + 1]!;
    return ALPHABET_CODE[tirage % ALPHABET_CODE.length];
  }).join('');
}

/** « ABCD EFGH … », même incomplet : sert aussi pendant la saisie. */
export function formaterCodeSecours(code: string): string {
  return (normaliserCode(code).match(/.{1,4}/g) ?? []).join(' ');
}

export const codeSecoursComplet = (saisie: string): boolean =>
  normaliserCode(saisie).length === LONGUEUR_CODE_SECOURS;

/** Le compte entre dans la clé : un même code n'ouvre pas deux enveloppes. */
const cleDuCode = (code: string, compteId: string): Uint8Array =>
  hkdf(
    sha256,
    new TextEncoder().encode(normaliserCode(code)),
    new TextEncoder().encode(compteId),
    new TextEncoder().encode(CONTEXTE),
    32,
  );

export function scellerLaPaire(
  code: string,
  compteId: string,
  nonce: Uint8Array,
  paire: PaireDeClesE2E,
): string {
  return sceller(cleDuCode(code, compteId), nonce, paire.cleePrivee, CONTEXTE);
}

/** `undefined` si le code n'est pas le bon. Ne lève jamais. */
export function ouvrirLaPaire(
  code: string,
  compteId: string,
  enveloppe: string,
): PaireDeClesE2E | undefined {
  try {
    // La clé publique se recalcule : une seule vérité, rien à comparer.
    return paireDepuisAlea(
      decoderBase64(ouvrir(cleDuCode(code, compteId), enveloppe, CONTEXTE)),
    );
  } catch {
    return undefined;
  }
}
