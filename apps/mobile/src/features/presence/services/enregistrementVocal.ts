/**
 * Enregistrement et lecture des notes vocales (§8.3).
 *
 * ## L’audio ne quitte jamais le téléphone en clair
 *
 * Le fichier produit par le micro est lu, encodé en base64, puis **scellé avec
 * la clé du couple** — la même que les messages. Ce qui part sur le réseau est
 * une enveloppe, et le serveur n’en connaît que la durée.
 *
 * À la lecture, le chemin inverse : on ouvre l’enveloppe, on écrit le clair
 * dans un fichier temporaire du cache, et on le donne au lecteur. Ce fichier
 * est le seul endroit où l’audio existe en clair hors mémoire ; il vit dans le
 * cache, que le système efface, et `oublierVocal` permet de le retirer
 * explicitement.
 *
 * ## Pourquoi passer par un fichier plutôt qu’un flux
 *
 * Le lecteur d’`expo-audio` prend une URI, pas un tampon d’octets. Écrire un
 * fichier temporaire est le seul moyen de lui donner du contenu déchiffré sans
 * réécrire un décodeur.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { ouvrirMessage, scellerMessage, LONGUEUR_NONCE } from '@lonlonbenu/shared';
import * as Crypto from 'expo-crypto';
import { estProvisoire } from '@/lib/conversation';
import { lireAudio } from '../api/chat.api';

/** Dossier des clairs temporaires, dans le cache et non dans les documents. */
const DOSSIER_VOCAL = `${FileSystem.cacheDirectory}vocaux/`;

/** Notes déjà écoutées, **encore scellées**, pour les réécouter hors ligne. */
const DOSSIER_SCELLES = `${FileSystem.cacheDirectory}vocaux-scelles/`;

/**
 * Notes pas encore parties, scellées elles aussi. Dans les documents : le
 * système peut vider le cache, et c'est ici le seul exemplaire.
 */
const DOSSIER_ENVOIS = `${FileSystem.documentDirectory}envois/`;

async function assurerLeDossier(dossier: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dossier);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dossier, { intermediates: true });
  }
}

const cheminScelle = (id: string) =>
  `${estProvisoire(id) ? DOSSIER_ENVOIS : DOSSIER_SCELLES}${id}`;

const effacer = (chemin: string) =>
  FileSystem.deleteAsync(chemin, { idempotent: true }).catch(() => undefined);

export async function garderAudioScelle(
  id: string,
  audioScelle: string,
): Promise<void> {
  await assurerLeDossier(estProvisoire(id) ? DOSSIER_ENVOIS : DOSSIER_SCELLES);
  await FileSystem.writeAsStringAsync(cheminScelle(id), audioScelle);
}

export async function lireAudioScelle(id: string): Promise<string | undefined> {
  try {
    const chemin = cheminScelle(id);
    const info = await FileSystem.getInfoAsync(chemin);
    return info.exists ? await FileSystem.readAsStringAsync(chemin) : undefined;
  } catch {
    return undefined;
  }
}

/** L'audio scellé d'une note : celui du téléphone, sinon celui du serveur. */
export async function chargerAudioScelle(
  coupleId: string,
  id: string,
): Promise<string> {
  const garde = await lireAudioScelle(id);
  if (garde) return garde;
  const recu = await lireAudio(coupleId, id);
  // Sans place sur le disque, on écoute quand même.
  await garderAudioScelle(id, recu).catch(() => undefined);
  return recu;
}

/** L'envoi est confirmé : son audio suit le message sous son vrai nom. */
export async function adopterVocal(idLocal: string, id: string): Promise<void> {
  try {
    await assurerLeDossier(DOSSIER_SCELLES);
    await FileSystem.moveAsync({
      from: cheminScelle(idLocal),
      to: cheminScelle(id),
    });
  } catch {
    // Il se rechargera du serveur à l'écoute.
  }
  await oublierVocal(idLocal);
}

/**
 * Scelle le fichier enregistré, prêt à partir.
 *
 * Le fichier source est effacé aussitôt : c’est l’enregistrement brut, il n’a
 * aucune raison de rester sur le disque une fois l’enveloppe faite.
 */
export async function scellerEnregistrement(
  cle: Uint8Array,
  uri: string,
): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const nonce = Crypto.getRandomBytes(LONGUEUR_NONCE);
  const scelle = scellerMessage(cle, nonce, base64);

  // Le brut n'a plus lieu d'être. Un échec d'effacement ne doit pas empêcher
  // l'envoi : le cache sera nettoyé par le système de toute façon.
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);

  return scelle;
}

/**
 * Ouvre une enveloppe audio et rend un chemin lisible par le lecteur.
 *
 * Rend `undefined` si l’enveloppe ne s’ouvre pas avec la clé courante — le
 * même cas que les messages d’avant un changement de clés. L’appelant affiche
 * alors une note illisible plutôt qu’un lecteur qui ne démarre jamais.
 */
export async function ouvrirVocal(
  cle: Uint8Array,
  messageId: string,
  audioScelle: string,
): Promise<string | undefined> {
  const chemin = `${DOSSIER_VOCAL}${messageId}.m4a`;

  // Déjà déchiffré au cours de cette session : on ne recommence pas.
  const info = await FileSystem.getInfoAsync(chemin);
  if (info.exists) return chemin;

  let base64: string;
  try {
    base64 = ouvrirMessage(cle, audioScelle);
  } catch {
    return undefined;
  }

  await assurerLeDossier(DOSSIER_VOCAL);
  await FileSystem.writeAsStringAsync(chemin, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return chemin;
}

/** Efface une note de ce téléphone, scellée et en clair. */
export async function oublierVocal(messageId: string): Promise<void> {
  await Promise.all([
    effacer(`${DOSSIER_VOCAL}${messageId}.m4a`),
    effacer(cheminScelle(messageId)),
  ]);
}

/**
 * Efface toutes les notes de ce téléphone.
 *
 * Appelé à la dissociation : les enveloppes disparaissent du serveur, mais un
 * fichier déchiffré resté dans le cache survivrait à la séparation.
 */
export async function oublierTousLesVocaux(): Promise<void> {
  await Promise.all([DOSSIER_VOCAL, DOSSIER_SCELLES, DOSSIER_ENVOIS].map(effacer));
}
