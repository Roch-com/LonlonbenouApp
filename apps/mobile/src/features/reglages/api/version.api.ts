import { lireAnnonceVersion, type AnnonceVersion } from '@lonlonbenu/shared';
import { appeler } from '@/lib/api/client';
import { ErreurApi } from '@/lib/api/erreurs';

/** Le nouveau binaire annoncé, s'il y en a un. */
export async function lireLAnnonce(): Promise<AnnonceVersion | undefined> {
  try {
    const reponse = await appeler<{ annonce?: unknown }>('/version', {
      sansJeton: true,
    });
    return lireAnnonceVersion(reponse?.annonce);
  } catch (erreur) {
    // Un serveur plus ancien que l'application n'a pas encore cette route.
    if (erreur instanceof ErreurApi && erreur.genre === 'introuvable') {
      return undefined;
    }
    throw erreur;
  }
}
