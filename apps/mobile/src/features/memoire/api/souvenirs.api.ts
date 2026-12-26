import type {
  SorteSouvenir,
  SouvenirScelle,
  TaillePhoto,
} from '@lonlonbenu/shared';
import { appeler } from '@/lib/api/client';

/**
 * Accès serveur au pôle ⑤.
 *
 * Le contenu voyage scellé : ces fonctions ne voient jamais un titre ni des
 * coordonnées. L'ouverture et le scellement se font dans le store, avec la
 * clé du couple.
 */
export async function listerSouvenirs(
  coupleId: string,
): Promise<{ souvenirs: SouvenirScelle[]; photosPossibles?: boolean }> {
  return appeler(`/couples/${coupleId}/souvenirs`);
}

export async function ajouterSouvenirServeur(
  coupleId: string,
  sorte: SorteSouvenir,
  jour: string,
  contenuScelle: string,
  photos: readonly string[],
): Promise<SouvenirScelle> {
  const { souvenir } = await appeler<{ souvenir: SouvenirScelle }>(
    `/couples/${coupleId}/souvenirs`,
    { methode: 'POST', corps: { sorte, jour, contenuScelle, photos } },
  );
  return souvenir;
}

/** `photos` absente : celles du souvenir ne bougent pas. */
export async function modifierSouvenirServeur(
  coupleId: string,
  id: string,
  jour: string,
  contenuScelle: string,
  photos?: readonly string[],
): Promise<SouvenirScelle> {
  const { souvenir } = await appeler<{ souvenir: SouvenirScelle }>(
    `/couples/${coupleId}/souvenirs/${id}`,
    { methode: 'PUT', corps: { jour, contenuScelle, photos } },
  );
  return souvenir;
}

export function supprimerSouvenirServeur(
  coupleId: string,
  id: string,
): Promise<void> {
  return appeler<void>(`/couples/${coupleId}/souvenirs/${id}`, {
    methode: 'DELETE',
  });
}

/** Annonce une photo, ou une vidéo si `dureeS` est là. Rend où déposer. */
export function annoncerPhoto(
  coupleId: string,
  poids: Record<TaillePhoto, number> & { dureeS?: number },
): Promise<{ id: string; envoi: Record<TaillePhoto, string> }> {
  return appeler(`/couples/${coupleId}/photos`, { methode: 'POST', corps: poids });
}

/** Adresses de lecture, valables quelques minutes. */
export async function liensPhotos(
  coupleId: string,
  ids: readonly string[],
  taille: TaillePhoto,
  videos = false,
): Promise<Record<string, string>> {
  const { liens } = await appeler<{ liens: Record<string, string> }>(
    `/couples/${coupleId}/photos?taille=${taille}&ids=${ids.join(',')}${videos ? '&videos=1' : ''}`,
  );
  return liens;
}
