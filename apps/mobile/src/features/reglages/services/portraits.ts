/**
 * Portraits : choisir, réduire, garder sur le téléphone.
 *
 * Le fichier gardé est scellé avec la clé de l'appareil, pas celle du couple :
 * la mienne doit pouvoir attendre ici tant que personne n'est relié, et aucune
 * des deux ne doit devenir illisible quand l'autre change de téléphone.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  COTE_PORTRAIT,
  imageEnBase64,
  LONGUEUR_NONCE,
  ouvrirOctets,
  POIDS_MAX_PORTRAIT,
  scellerOctets,
} from '@lonlonbenu/shared';
import { cleDuCoffre } from '@/lib/chiffrement';

export type Role = 'moi' | 'autre';
/** Les images gardées ici : les deux portraits, et la photo du couple. */
export type Cliche = Role | 'couple';
export type SourcePhoto = 'camera' | 'galerie';

export class AccesRefuse extends Error {}

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  exif: false,
  quality: 1,
};

/** Dans les documents : le système vide le cache, et la mienne peut n'exister qu'ici. */
const dossier = () => new Directory(Paths.document, 'portraits');

const fichier = (role: Cliche) => new File(dossier(), role);

function effacer(cible: File): void {
  try {
    if (cible.exists) cible.delete();
  } catch {
    // Scellé, ou dans un cache que le système videra.
  }
}

/** Ouvre l'appareil photo ou la galerie. Rien si l'on referme. */
export async function prendreUneImage(
  source: SourcePhoto,
): Promise<string | undefined> {
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) throw new AccesRefuse();
  }
  const choix =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({
          ...OPTIONS,
          cameraType: ImagePicker.CameraType.front,
        })
      : await ImagePicker.launchImageLibraryAsync(OPTIONS);
  return choix.canceled ? undefined : choix.assets[0]?.uri;
}

/**
 * L'image choisie juste avant qu'Android ne ferme l'application : l'appareil
 * photo prend beaucoup de mémoire, et sur un petit téléphone cela arrive.
 */
export async function imageEnSuspens(): Promise<string | undefined> {
  const suspens = await ImagePicker.getPendingResultAsync();
  return suspens && 'assets' in suspens ? suspens.assets?.[0]?.uri : undefined;
}

/** Scellé puis en base64 : l'enveloppe pèse un tiers de plus que l'image. */
const POIDS_MAX_IMAGE = Math.floor((POIDS_MAX_PORTRAIT * 3) / 4) - 100;

/**
 * Un carré, de 512 pixels pour un portrait. La réécriture emporte le lieu et l'heure que
 * l'appareil photo avait inscrits, et aucune copie en clair ne reste derrière.
 */
export async function reduire(
  uri: string,
  coteVoulu: number = COTE_PORTRAIT,
): Promise<Uint8Array> {
  const source = new File(uri);
  try {
    const originale = await ImageManipulator.manipulate(uri).renderAsync();
    const { width, height } = originale;
    const cote = Math.min(width, height);
    // Toutes les galeries d'Android ne respectent pas le cadrage demandé.
    const carree = await ImageManipulator.manipulate(originale)
      .crop({
        originX: Math.floor((width - cote) / 2),
        originY: Math.floor((height - cote) / 2),
        width: cote,
        height: cote,
      })
      .resize({ width: Math.min(cote, coteVoulu) })
      .renderAsync();

    for (const compress of [0.82, 0.6, 0.35]) {
      const { uri: sortie } = await carree.saveAsync({
        format: SaveFormat.JPEG,
        compress,
      });
      const claire = new File(sortie);
      try {
        const octets = await claire.bytes();
        if (octets.length <= POIDS_MAX_IMAGE) return octets;
      } finally {
        effacer(claire);
      }
    }
    throw new Error('Image trop lourde');
  } finally {
    // Seulement la copie du cache, jamais une photo de la pellicule.
    if (uri.startsWith(Paths.cache.uri)) effacer(source);
  }
}

export async function garderPortrait(
  role: Cliche,
  octets: Uint8Array,
): Promise<void> {
  const scelle = scellerOctets(
    await cleDuCoffre(),
    Crypto.getRandomBytes(LONGUEUR_NONCE),
    octets,
  );
  const d = dossier();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  const cible = fichier(role);
  cible.create({ overwrite: true });
  cible.write(scelle);
}

/** Lève si le fichier manque ou ne s'ouvre plus. */
export async function lirePortrait(role: Cliche): Promise<Uint8Array> {
  return ouvrirOctets(await cleDuCoffre(), await fichier(role).bytes());
}

export const effacerPortrait = (role: Cliche) => effacer(fichier(role));

export function effacerLesPortraits(): void {
  try {
    const d = dossier();
    if (d.exists) d.delete();
  } catch {
    // Scellés de toute façon.
  }
}

export const enImage = (octets: Uint8Array) =>
  `data:image/jpeg;base64,${imageEnBase64(octets)}`;
