/**
 * Photos de l'album (§8.15) : choisir, réduire, sceller, déposer, relire.
 *
 * ## Rien ne part en clair
 *
 * L'image est réduite puis scellée avec la clé du couple avant de quitter le
 * téléphone. La réduction réécrit le fichier, ce qui emporte au passage le lieu
 * et l'heure que l'appareil photo y avait inscrits.
 *
 * ## Rien ne reste en clair
 *
 * Le cache garde les fichiers **scellés**, tels que reçus. L'image ouverte ne
 * vit qu'en mémoire, le temps de l'affichage.
 */
import { Directory, File, Paths } from 'expo-file-system';
import {
  createDownloadResumable,
  FileSystemUploadType,
  uploadAsync,
} from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  COTE_PHOTO,
  imageEnBase64,
  LONGUEUR_NONCE,
  ouvrirOctets,
  scellerOctets,
  type TaillePhoto,
} from '@lonlonbenu/shared';
import { ErreurApi } from '@/lib/api/erreurs';
import { annoncerPhoto, liensPhotos } from '../api/souvenirs.api';
import { apercuDeVideo, preparerLaVideo, videosPossibles } from './moduleVideos';

const QUALITE: Record<TaillePhoto, number> = { pleine: 0.78, vignette: 0.7 };

const dossier = () => new Directory(Paths.cache, 'album');

function fichierDuCache(nom: string): File {
  const d = dossier();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return new File(d, nom);
}

export function retirerDuCache(fichier: File): void {
  try {
    if (fichier.exists) fichier.delete();
  } catch {
    // Le cache appartient au système, qui finira par le vider.
  }
}

/** Un fichier choisi dans la galerie, pas encore préparé. */
export interface MediaChoisi {
  uri: string;
  /** Présent pour une vidéo : une de ses images, et sa durée. */
  video?: { apercu: string; dureeS: number };
}

/** Ouvre la galerie. Rend les fichiers choisis, ou rien si l'on referme. */
export async function choisirDesMedias(maximum: number): Promise<MediaChoisi[]> {
  const choix = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: videosPossibles ? ['images', 'videos'] : ['images'],
    allowsMultipleSelection: maximum > 1,
    selectionLimit: maximum,
    orderedSelection: true,
    exif: false,
  });
  if (choix.canceled) return [];
  // Certaines galeries d'Android ignorent la limite demandée.
  const choisis: MediaChoisi[] = [];
  for (const { uri, type, duration } of choix.assets.slice(0, maximum)) {
    choisis.push(
      type === 'video'
        ? {
            uri,
            video: {
              apercu: await apercuDeVideo(uri),
              dureeS: Math.round((duration ?? 0) / 1000),
            },
          }
        : { uri },
    );
  }
  return choisis;
}

/** Réduit, scelle, et rend le fichier prêt à partir. */
async function preparer(
  cle: Uint8Array,
  uri: string,
  taille: TaillePhoto,
  cote = COTE_PHOTO[taille],
): Promise<File> {
  const originale = await ImageManipulator.manipulate(uri).renderAsync();
  const { width, height } = originale;
  const reduite =
    Math.max(width, height) <= cote
      ? originale
      : await ImageManipulator.manipulate(originale)
          .resize(width >= height ? { width: cote } : { height: cote })
          .renderAsync();

  const enregistree = await reduite.saveAsync({
    format: SaveFormat.JPEG,
    compress: QUALITE[taille],
  });
  const claire = new File(enregistree.uri);
  try {
    const scellee = scellerOctets(
      cle,
      Crypto.getRandomBytes(LONGUEUR_NONCE),
      await claire.bytes(),
    );
    const sortie = fichierDuCache(`envoi-${Crypto.randomUUID()}`);
    sortie.create({ overwrite: true });
    sortie.write(scellee);
    return sortie;
  } finally {
    retirerDuCache(claire);
  }
}

/**
 * Photos déjà déposées, par fichier d'origine. Si l'enregistrement du souvenir
 * échoue après elles, recommencer ne les renvoie pas.
 */
const deposees = new Map<string, string>();

/** L'image d'une vidéo se voit en pleine largeur : une vignette y serait floue. */
const COTE_IMAGE_VIDEO = 900;

/** Dépose une photo ou une vidéo et rend son identifiant. */
export async function deposerMedia(
  cle: Uint8Array,
  coupleId: string,
  { uri, video }: MediaChoisi,
  surEtape: (etape: string) => void,
): Promise<string> {
  const dejaLa = deposees.get(uri);
  if (dejaLa) return dejaLa;

  const fichiers: Partial<Record<TaillePhoto, File>> = {};
  try {
    // L'une après l'autre : deux images entières à la fois en mémoire, c'est
    // assez pour qu'un petit téléphone ferme l'application.
    let dureeS: number | undefined;
    if (video) {
      surEtape('préparation');
      fichiers.pleine = fichierDuCache(`envoi-${Crypto.randomUUID()}`);
      dureeS = await preparerLaVideo(cle, uri, fichiers.pleine.uri, (pourcent) =>
        surEtape(`préparation ${pourcent} %`),
      );
    } else {
      fichiers.pleine = await preparer(cle, uri, 'pleine');
    }
    const { pleine } = fichiers;
    const vignette = (fichiers.vignette = video
      ? await preparer(cle, video.apercu, 'vignette', COTE_IMAGE_VIDEO)
      : await preparer(cle, uri, 'vignette'));
    if (video) surEtape('envoi');

    const { id, envoi } = await annoncerPhoto(coupleId, {
      pleine: pleine.size,
      vignette: vignette.size,
      ...(dureeS ? { dureeS } : {}),
    });
    await envoyer(envoi.vignette, vignette);
    await envoyer(envoi.pleine, pleine);

    // Déjà là : on la garde, l'afficher ne coûtera pas un téléchargement.
    vignette.move(fichierDuCache(`${id}-vignette`));
    delete fichiers.vignette;

    deposees.set(uri, id);
    return id;
  } finally {
    for (const fichier of Object.values(fichiers)) retirerDuCache(fichier);
  }
}

async function envoyer(adresse: string, fichier: File): Promise<void> {
  let statut: number;
  try {
    ({ status: statut } = await uploadAsync(adresse, fichier.uri, {
      httpMethod: 'PUT',
      uploadType: FileSystemUploadType.BINARY_CONTENT,
    }));
  } catch (cause) {
    throw new ErreurApi('hors_ligne', (cause as Error).message);
  }
  if (statut < 200 || statut >= 300) {
    throw new ErreurApi('serveur', `Dépôt refusé (${statut})`, statut);
  }
}

/** Le souvenir est enregistré : ses photos ne peuvent plus servir à un autre. */
export function oublierLesDepots(): void {
  deposees.clear();
}

/** Images ouvertes, les plus récentes à la fin. Mémoire seulement. */
const ouvertes = new Map<string, string>();
const GARDEES: Record<TaillePhoto, number> = { vignette: 80, pleine: 4 };

function retenir(nom: string, taille: TaillePhoto, image: string): void {
  ouvertes.set(nom, image);
  const memeTaille = [...ouvertes.keys()].filter((n) => n.endsWith(taille));
  for (const ancienne of memeTaille.slice(0, -GARDEES[taille])) {
    ouvertes.delete(ancienne);
  }
}

/** Ce qui est déjà ouvert, sans attendre : évite un clignotement au défilement. */
export const photoEnMemoire = (id: string, taille: TaillePhoto) =>
  ouvertes.get(`${id}-${taille}`);

/** Le fichier scellé, tel que déposé. Téléchargé s'il n'est pas déjà là. */
export async function fichierScelle(
  coupleId: string,
  id: string,
  taille: TaillePhoto,
  video = false,
): Promise<File> {
  const fichier = fichierDuCache(`${id}-${taille}`);
  if (!fichier.exists) await telecharger(coupleId, id, taille, fichier, video);
  return fichier;
}

/** Lit une photo, depuis le cache s'il l'a. Rend de quoi l'afficher. */
export async function lirePhoto(
  cle: Uint8Array,
  coupleId: string,
  id: string,
  taille: TaillePhoto,
): Promise<string> {
  const nom = `${id}-${taille}`;
  const enMemoire = ouvertes.get(nom);
  if (enMemoire) return enMemoire;

  const fichier = await fichierScelle(coupleId, id, taille);

  try {
    const image = `data:image/jpeg;base64,${imageEnBase64(
      ouvrirOctets(cle, await fichier.bytes()),
    )}`;
    retenir(nom, taille, image);
    return image;
  } catch (erreur) {
    // Un fichier tronqué resterait illisible à jamais : on le reprendra.
    retirerDuCache(fichier);
    throw erreur;
  }
}

async function telecharger(
  coupleId: string,
  id: string,
  taille: TaillePhoto,
  destination: File,
  video: boolean,
): Promise<void> {
  const lien = await demanderLeLien(coupleId, id, taille, video);
  // Dans un fichier à part, déplacé une fois complet : une coupure ne laisse
  // pas une moitié d'image sous le nom définitif.
  const nomPartiel = `recu-${Crypto.randomUUID()}`;
  const partiel = fichierDuCache(nomPartiel);
  try {
    const recu = await createDownloadResumable(lien, partiel.uri).downloadAsync();
    if (recu?.status !== 200) {
      throw new ErreurApi('serveur', 'Photo indisponible', recu?.status);
    }
    if (!destination.exists) partiel.move(destination);
  } finally {
    // Par son nom : après `move`, `partiel` désigne le fichier définitif.
    retirerDuCache(fichierDuCache(nomPartiel));
  }
}

interface Demande {
  id: string;
  rendre: (lien: string) => void;
  refuser: (erreur: unknown) => void;
}
const demandes = new Map<string, Demande[]>();

/**
 * Réunit en une requête les adresses demandées au même instant : tout un écran
 * de vignettes en réclame une vingtaine d'un coup.
 */
function demanderLeLien(
  coupleId: string,
  id: string,
  taille: TaillePhoto,
  video: boolean,
): Promise<string> {
  return new Promise((rendre, refuser) => {
    const lot = `${coupleId}/${taille}/${video}`;
    const enCours = demandes.get(lot);
    if (enCours) {
      enCours.push({ id, rendre, refuser });
      return;
    }
    demandes.set(lot, [{ id, rendre, refuser }]);
    setTimeout(() => {
      const toutes = demandes.get(lot) ?? [];
      demandes.delete(lot);
      // Le serveur en accepte cinquante à la fois.
      for (let i = 0; i < toutes.length; i += 50) {
        void repondre(coupleId, taille, toutes.slice(i, i + 50), video);
      }
    }, 30);
  });
}

async function repondre(
  coupleId: string,
  taille: TaillePhoto,
  lot: readonly Demande[],
  video: boolean,
): Promise<void> {
  try {
    const ids = [...new Set(lot.map((d) => d.id))];
    const liens = await liensPhotos(coupleId, ids, taille, video);
    for (const { id, rendre, refuser } of lot) {
      const lien = liens[id];
      if (lien) rendre(lien);
      else refuser(new ErreurApi('introuvable', 'Photo retirée', 404));
    }
  } catch (erreur) {
    for (const { refuser } of lot) refuser(erreur);
  }
}

/** Efface tout ce que le téléphone gardait : mémoire et fichiers. */
export function oublierLesPhotos(): void {
  ouvertes.clear();
  deposees.clear();
  try {
    const d = dossier();
    if (d.exists) d.delete();
  } catch {
    // Scellés de toute façon, et la clé est partie avant eux.
  }
}
