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
  scellerLaPaire,
} from '@lonlonbenu/shared';
import { deposerSecours, lireSecours, publierClePublique } from '../api/chat.api';
import { useChat } from '../stores/chatStore';
import { adopterLaPaire, paireDeLAppareil } from './clesMessages';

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
