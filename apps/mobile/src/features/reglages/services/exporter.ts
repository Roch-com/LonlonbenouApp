/**
 * Portabilité (§8.18 du cahier) : écrit l'export et ouvre la feuille de partage.
 *
 * ## Pourquoi le déchiffrement se fait ici
 *
 * Le serveur rend les messages **scellés** : il ne détient aucune clé privée,
 * et un export « lisible » produit par lui signifierait que la promesse de
 * chiffrement de bout en bout est fausse. C'est donc l'application, seule
 * détentrice des clés, qui ouvre les enveloppes au moment d'écrire le fichier.
 *
 * Les messages qu'elle n'arrive pas à ouvrir — chiffrés avec des clés
 * disparues lors d'une réinstallation — sortent marqués comme tels plutôt que
 * silencieusement omis : un export qui perd des lignes sans le dire vaut moins
 * qu'un export honnête et incomplet.
 */
// API héritée : elle écrit un fichier en une ligne. La nouvelle (File/Paths)
// est plus riche, mais on n’a besoin ici que de poser un JSON dans le cache
// avant de le passer à la feuille de partage du système.
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { ouvrirMessage } from '@lonlonbenu/shared';
import { cleDeMessages } from '@/features/presence/services/clesMessages';
import { demanderExport } from '../api/compte.api';

const CHEMIN = `${FileSystem.cacheDirectory}lonlonbenu-export.json`;

const ILLISIBLE =
  '[message chiffré avec une clé qui n’existe plus sur cet appareil]';

function ouvrir(cle: Uint8Array | undefined, enveloppe: string): string {
  if (!cle) return ILLISIBLE;
  try {
    const clair = ouvrirMessage(cle, enveloppe);
    return (JSON.parse(clair) as { texte?: string }).texte ?? clair;
  } catch {
    return ILLISIBLE;
  }
}

/** Rend le chemin du fichier si ce téléphone ne sait pas le partager. */
export async function exporterMesDonnees(
  clePubliqueAutre: string | undefined,
): Promise<string | undefined> {
  // La copie en clair de la fois d'avant. Pas juste après le partage :
  // l'application choisie peut encore être en train de la lire.
  await FileSystem.deleteAsync(CHEMIN, { idempotent: true });

  const { chat_scelle, ...reste } = await demanderExport();
  const cle =
    chat_scelle.length > 0 && clePubliqueAutre
      ? await cleDeMessages(clePubliqueAutre)
      : undefined;
  const chat = chat_scelle.map((m) => ({
    id: m.id,
    auteurId: m.auteurId,
    envoyeLe: m.envoyeLe,
    texte: ouvrir(cle, m.enveloppe),
  }));

  await FileSystem.writeAsStringAsync(
    CHEMIN,
    JSON.stringify({ ...reste, chat }, null, 2),
  );

  if (!(await Sharing.isAvailableAsync())) return CHEMIN;
  await Sharing.shareAsync(CHEMIN, {
    mimeType: 'application/json',
    dialogTitle: 'Vos données LONLONBENU',
  });
  return undefined;
}
