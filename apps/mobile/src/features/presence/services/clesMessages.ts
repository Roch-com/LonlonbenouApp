/**
 * Gestion de la paire de clés de messages.
 *
 * **La clé privée ne quitte jamais l'appareil en clair.** Elle vit dans le
 * trousseau système, à côté de la clé du coffre et du code de verrouillage ;
 * seule la clé publique est publiée au serveur. Si la personne crée un code de
 * secours, il en reçoit aussi une copie scellée qu'il ne peut pas ouvrir.
 *
 * Elle n'est pas dérivée du mot de passe ni du code d'appairage : elle est
 * tirée au hasard une fois, à la première ouverture du chat. Conséquence à
 * assumer et à afficher clairement : **sans code de secours, perdre l'appareil,
 * c'est perdre l'historique**.
 */
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import {
  deriverCleDeMessages,
  ouvrirLesClesRendues,
  LONGUEUR_CLE_PRIVEE,
  paireDepuisAlea,
  rattacherLesPrecedentes,
  type PaireDeClesE2E,
} from '@lonlonbenu/shared';

const ENTREE_PAIRE = 'lonlonbenu.chat.paire';

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

let paireEnCours: Promise<PaireDeClesE2E> | undefined;

/**
 * Rend la paire de l'appareil, en la créant à la première demande.
 *
 * Les demandes simultanées partagent la même lecture : à la toute première
 * ouverture, deux créations concurrentes auraient publié une clé et rangé
 * l'autre.
 */
export function paireDeLAppareil(): Promise<PaireDeClesE2E> {
  paireEnCours ??= lireOuCreerLaPaire().finally(() => {
    paireEnCours = undefined;
  });
  return paireEnCours;
}

async function lireOuCreerLaPaire(): Promise<PaireDeClesE2E> {
  const brut = await SecureStore.getItemAsync(ENTREE_PAIRE, OPTIONS);
  if (brut) {
    try {
      return JSON.parse(brut) as PaireDeClesE2E;
    } catch {
      console.warn('[chat] paire de clés illisible, régénération');
    }
  }

  const paire = paireDepuisAlea(Crypto.getRandomBytes(LONGUEUR_CLE_PRIVEE));
  await SecureStore.setItemAsync(ENTREE_PAIRE, JSON.stringify(paire), OPTIONS);
  return paire;
}

/** Le trousseau n'accepte ni `+`, ni `/`, ni `=` dans un nom d'entrée. */
const entreeRangee = (clePublique: string) =>
  `${ENTREE_PAIRE}.${clePublique.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')}`;

/**
 * Prend une autre paire. L'ancienne est rangée, pas détruite : elle peut être
 * celle d'un autre compte ouvert sur ce même téléphone.
 */
export async function adopterLaPaire(paire: PaireDeClesE2E): Promise<void> {
  const actuelle = await paireDeLAppareil();
  if (actuelle.clePublique === paire.clePublique) return;
  await SecureStore.setItemAsync(
    entreeRangee(actuelle.clePublique),
    JSON.stringify(actuelle),
    OPTIONS,
  );
  await SecureStore.setItemAsync(ENTREE_PAIRE, JSON.stringify(paire), OPTIONS);
  derivee = undefined;
}

/** Reprend une paire rangée ici. Faux si ce téléphone ne l'a jamais eue. */
export async function reprendreLaPaire(clePublique: string): Promise<boolean> {
  const brut = await SecureStore.getItemAsync(entreeRangee(clePublique), OPTIONS);
  if (!brut) return false;
  await adopterLaPaire(JSON.parse(brut) as PaireDeClesE2E);
  return true;
}

/** De quoi relire le passé : clés que l'autre a quittées, clés qu'il a rendues. */
let passe: { anciennes: readonly string[]; rendues?: string | undefined } = {
  anciennes: [],
};

/**
 * À dire avant de poser les clés : la prochaine lecture peut en avoir besoin.
 * Vrai si le passé a changé : ce qui se disait illisible est à rouvrir.
 */
export function connaitreLePasse(
  anciennes: readonly string[] = [],
  rendues?: string,
): boolean {
  if (anciennes.join() === passe.anciennes.join() && rendues === passe.rendues) {
    return false;
  }
  passe = { anciennes, rendues };
  // Une clé neuve en mémoire : les écrans rouvrent ce qu'ils avaient rangé.
  derivee = undefined;
  return true;
}

/** Les clés d'avant, préparées à la première enveloppe qui les réclame. */
function clesDAvant(
  cleePrivee: string,
  enVigueur: Uint8Array,
): () => readonly Uint8Array[] {
  let pour: typeof passe | undefined;
  let cles: Uint8Array[] = [];
  return () => {
    if (pour !== passe) {
      pour = passe;
      // La plus récente d'abord : c'est la plus probable.
      const derivees = [...passe.anciennes]
        .reverse()
        .map((ancienne) => deriverCleDeMessages(cleePrivee, ancienne));
      cles = passe.rendues
        ? [
            ...derivees,
            ...ouvrirLesClesRendues([enVigueur, ...derivees], passe.rendues),
          ]
        : derivees;
    }
    return cles;
  };
}

/** Dernière clé dérivée, en mémoire seulement. */
let derivee: { autre: string; cle: Promise<Uint8Array> } | undefined;

/**
 * Clé de messages du couple. Jamais stockée.
 *
 * L'échange X25519 est long en JavaScript, et chaque écran le refaisait : on
 * retient la dernière clé le temps de la session. `effacerLaPaire` l'oublie.
 */
export function cleDeMessages(clePubliqueAutre: string): Promise<Uint8Array> {
  if (derivee?.autre === clePubliqueAutre) return derivee.cle;

  const cle = paireDeLAppareil().then(({ cleePrivee }) => {
    const enVigueur = deriverCleDeMessages(cleePrivee, clePubliqueAutre);
    rattacherLesPrecedentes(enVigueur, clesDAvant(cleePrivee, enVigueur));
    return enVigueur;
  });
  const entree = { autre: clePubliqueAutre, cle };
  derivee = entree;
  // Un trousseau indisponible un instant ne doit pas condamner la session.
  cle.catch(() => {
    if (derivee === entree) derivee = undefined;
  });
  return cle;
}

export async function effacerLaPaire(): Promise<void> {
  derivee = undefined;
  passe = { anciennes: [] };
  await SecureStore.deleteItemAsync(ENTREE_PAIRE, OPTIONS);
  // Une dérivation lancée pendant l'effacement porterait encore l'ancienne.
  derivee = undefined;
}
