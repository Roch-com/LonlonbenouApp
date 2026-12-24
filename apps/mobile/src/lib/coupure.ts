import type { appeler as appelerReel } from './api/client';

/** Les réponses qui disent que la coupure a déjà eu lieu. */
const DEJA_COUPE = ['deja_dissocie', 'introuvable', 'couple_dissocie'];

/**
 * Demande la séparation au serveur. Lève tant qu'il ne l'a pas confirmée.
 *
 * Le couple lui est demandé, et non lu sur le téléphone : absent de la mémoire,
 * il peut n'être qu'une lecture qui a échoué.
 */
export async function couperSurLeServeur(
  appeler: typeof appelerReel,
): Promise<void> {
  const { coupleId } = await appeler<{ coupleId?: string }>('/moi');
  if (!coupleId) return;
  try {
    await appeler(`/couples/${coupleId}/dissociation`, { methode: 'POST' });
  } catch (erreur) {
    // L'autre l'a demandé au même moment, ou la première réponse s'est perdue.
    const motif = (erreur as { motif?: string } | undefined)?.motif;
    if (!motif || !DEJA_COUPE.includes(motif)) {
      throw erreur;
    }
  }
}
