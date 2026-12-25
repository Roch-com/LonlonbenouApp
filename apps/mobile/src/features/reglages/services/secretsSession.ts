/**
 * Le jeton de rafraîchissement vit dans le trousseau système, à côté de la clé
 * du coffre et du code de verrouillage.
 *
 * **Le jeton d'accès, lui, n'est jamais écrit nulle part** : il dure dix
 * minutes et se retrouve en une requête. L'écrire sur le disque l'exposerait
 * pendant dix minutes pour ne rien gagner.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const ENTREE_RAFRAICHISSEMENT = 'lonlonbenu.session.rafraichissement';
const ENTREE_PARTENAIRE = 'lonlonbenu.session.partenaire';
const ENTREE_COUPLE = 'lonlonbenu.session.couple';
const ENTREE_APPAREIL = 'lonlonbenu.appareil.id';

const OPTIONS: SecureStore.SecureStoreOptions = {
  // Le rafraîchissement doit fonctionner au retour d'arrière-plan, donc après
  // le premier déverrouillage plutôt qu'à écran allumé seulement.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

export async function enregistrerRafraichissement(jeton: string): Promise<void> {
  await SecureStore.setItemAsync(ENTREE_RAFRAICHISSEMENT, jeton, OPTIONS);
}

export async function lireRafraichissement(): Promise<string | undefined> {
  return (
    (await SecureStore.getItemAsync(ENTREE_RAFRAICHISSEMENT, OPTIONS)) ?? undefined
  );
}

export async function enregistrerPartenaireId(id: string): Promise<void> {
  await SecureStore.setItemAsync(ENTREE_PARTENAIRE, id, OPTIONS);
}

export async function lirePartenaireId(): Promise<string | undefined> {
  return (await SecureStore.getItemAsync(ENTREE_PARTENAIRE, OPTIONS)) ?? undefined;
}

/** Sans lui, ouvrir l'application hors ligne ne laissait même pas écrire. */
export async function enregistrerCoupleId(id: string | undefined): Promise<void> {
  if (id) await SecureStore.setItemAsync(ENTREE_COUPLE, id, OPTIONS);
  else await SecureStore.deleteItemAsync(ENTREE_COUPLE, OPTIONS);
}

export async function lireCoupleId(): Promise<string | undefined> {
  return (await SecureStore.getItemAsync(ENTREE_COUPLE, OPTIONS)) ?? undefined;
}

/**
 * Ce qui permet au serveur de reconnaître ce téléphone, et de prévenir quand un
 * autre se connecte. Tiré au hasard, il ne dit rien du matériel. Il survit à la
 * déconnexion : son propre téléphone ne doit pas s'annoncer comme un inconnu.
 */
export async function identifiantAppareil(): Promise<string | undefined> {
  try {
    const connu = await SecureStore.getItemAsync(ENTREE_APPAREIL, OPTIONS);
    if (connu) return connu;
    const neuf = Crypto.randomUUID();
    await SecureStore.setItemAsync(ENTREE_APPAREIL, neuf, OPTIONS);
    return neuf;
  } catch {
    // Un trousseau indisponible ne doit pas empêcher de se connecter.
    return undefined;
  }
}

export async function effacerSession(): Promise<void> {
  await SecureStore.deleteItemAsync(ENTREE_RAFRAICHISSEMENT, OPTIONS);
  await SecureStore.deleteItemAsync(ENTREE_PARTENAIRE, OPTIONS);
  await SecureStore.deleteItemAsync(ENTREE_COUPLE, OPTIONS);
}
