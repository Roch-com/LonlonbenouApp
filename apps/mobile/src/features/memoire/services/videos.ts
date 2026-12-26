/**
 * Regarder une vidéo de l'album.
 *
 * Le lecteur du système lit un fichier, pas de la mémoire : la vidéo ouverte
 * passe donc par le cache, seule exception à « rien ne reste en clair ». Une
 * seule à la fois, effacée dès qu'on la quitte, et au lancement s'il en
 * restait une d'une fermeture brutale.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import { fichierScelle, retirerDuCache } from './photos';
import { ouvrirLaVideo } from './moduleVideos';

const dossier = () => new Directory(Paths.cache, 'lecture');

export function fermerLesVideos(): void {
  try {
    const d = dossier();
    if (d.exists) d.delete();
  } catch {
    // Le prochain lancement réessaiera.
  }
}

fermerLesVideos();

/** Rend l'adresse d'un fichier lisible, à refermer avec `fermerLesVideos`. */
export async function ouvrirVideo(
  cle: Uint8Array,
  coupleId: string,
  id: string,
): Promise<string> {
  const scellee = await fichierScelle(coupleId, id, 'pleine', true);
  fermerLesVideos();
  dossier().create({ intermediates: true, idempotent: true });
  const claire = new File(dossier(), `${Crypto.randomUUID()}.mp4`);
  try {
    await ouvrirLaVideo(cle, scellee.uri, claire.uri);
  } catch (erreur) {
    retirerDuCache(scellee);
    throw erreur;
  }
  return claire.uri;
}
