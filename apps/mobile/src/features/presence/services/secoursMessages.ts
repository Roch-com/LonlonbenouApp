/**
 * Sauvegarder et retrouver la clé des messages.
 *
 * Le code ne quitte jamais ce fichier et l'écran qui l'affiche : ni journal, ni
 * stockage, ni réseau.
 */
import * as Crypto from 'expo-crypto';
import {
  ALEA_CODE_SECOURS,
  codeSecoursDepuisAlea,
  LONGUEUR_NONCE,
  ouvrirLaPaire,
  precedentesDe,
  scellerLaPaire,
  scellerLesClesRendues,
} from '@lonlonbenu/shared';
import {
  deposerClesRendues,
  deposerSecours,
  lireSecours,
  publierClePublique,
} from '../api/chat.api';
import { useChat } from '../stores/chatStore';
import { adopterLaPaire, cleDeMessages, paireDeLAppareil } from './clesMessages';

export const nouveauCodeSecours = (): string =>
  codeSecoursDepuisAlea(Crypto.getRandomBytes(ALEA_CODE_SECOURS));

export async function sauvegarderMaCle(
  coupleId: string,
  moiId: string,
  code: string,
): Promise<void> {
  const paire = await paireDeLAppareil();
  const enveloppe = scellerLaPaire(
    code,
    moiId,
    Crypto.getRandomBytes(LONGUEUR_NONCE),
    paire,
  );
  await useChat
    .getState()
    .poserLesCles(await deposerSecours(coupleId, paire.clePublique, enveloppe));
}

export async function oublierMaSauvegarde(coupleId: string): Promise<void> {
  const { clePublique } = await paireDeLAppareil();
  await useChat
    .getState()
    .poserLesCles(await deposerSecours(coupleId, clePublique, null));
}

/** Faux si le code n'est pas le bon. */
export async function retrouverMaCle(
  coupleId: string,
  moiId: string,
  code: string,
): Promise<boolean> {
  const paire = ouvrirLaPaire(code, moiId, await lireSecours(coupleId));
  if (!paire) return false;
  await adopterLaPaire(paire);
  // Republier la bonne clé dit au serveur que ce téléphone peut écrire.
  await useChat
    .getState()
    .poserLesCles(await publierClePublique(coupleId, paire.clePublique));
  return true;
}

/** Irréversible ici : ce qui était scellé ne s'y ouvrira plus. L'autre le garde. */
export async function repartirAvecUneCleNeuve(coupleId: string): Promise<void> {
  const { clePublique } = await paireDeLAppareil();
  await useChat
    .getState()
    .poserLesCles(await publierClePublique(coupleId, clePublique, true));
}

/**
 * Rend à l'autre ce que ce téléphone sait encore lire. `cleDeLAutre` est celle
 * dont la personne vient de comparer le nombre, pas une plus récente.
 */
export async function rendreSesMessages(
  coupleId: string,
  cleDeLAutre: string,
): Promise<void> {
  const cle = await cleDeMessages(cleDeLAutre);
  const enveloppe = scellerLesClesRendues(
    cle,
    Crypto.getRandomBytes(LONGUEUR_NONCE),
    precedentesDe(cle),
  );
  await useChat
    .getState()
    .poserLesCles(await deposerClesRendues(coupleId, cleDeLAutre, enveloppe));
}
