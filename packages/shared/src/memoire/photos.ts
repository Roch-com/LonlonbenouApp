/**
 * Pôle ⑤ — photos de l'album (§8.15).
 *
 * L'image est réduite puis scellée sur le téléphone, avec la clé du couple :
 * ni le serveur ni l'hébergeur des fichiers ne peuvent la regarder.
 *
 * Deux tailles sont déposées. Un album qui déchiffrerait dix photos entières
 * pour montrer dix vignettes ferait ramer le téléphone et viderait le forfait.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { LONGUEUR_NONCE } from '../privacy/coffre';
import { avecLesPrecedentes } from '../chiffrement/anciennesCles';

export type TaillePhoto = 'pleine' | 'vignette';

/** Assez pour raconter un moment, pas assez pour vider une pellicule. */
export const PHOTOS_PAR_SOUVENIR = 4;

/** Plus grand côté, en pixels. */
export const COTE_PHOTO: Record<TaillePhoto, number> = {
  pleine: 1600,
  vignette: 480,
};

/** Poids maximal d'une image scellée. Le serveur refuse au-delà. */
export const POIDS_MAX_PHOTO: Record<TaillePhoto, number> = {
  pleine: 4_000_000,
  vignette: 400_000,
};

/** Au-delà, la vidéo est coupée. Une minute se regarde, dix s'oublient. */
export const DUREE_MAX_VIDEO_S = 60;

/** Poids maximal d'une vidéo scellée. Une minute en pèse environ quinze. */
export const POIDS_MAX_VIDEO = 40_000_000;

/** Durées des vidéos d'un souvenir, en secondes, par identifiant. */
export type DureesVideos = Record<string, number>;

/** Place totale d'un couple : un millier de photos, une soixantaine de vidéos. */
export const POIDS_MAX_ALBUM = 2_000_000_000;

/** Le nonce, puis l'image scellée. Rien n'indique qu'il s'agit d'une image. */
export function scellerOctets(
  cle: Uint8Array,
  nonce: Uint8Array,
  clair: Uint8Array,
): Uint8Array {
  if (nonce.length !== LONGUEUR_NONCE) {
    throw new Error(`Nonce de ${LONGUEUR_NONCE} octets attendu`);
  }
  const scelle = xchacha20poly1305(cle, nonce).encrypt(clair);
  const sortie = new Uint8Array(nonce.length + scelle.length);
  sortie.set(nonce);
  sortie.set(scelle, nonce.length);
  return sortie;
}

/** Lève si la clé ne convient pas ou si un seul octet a changé. */
export function ouvrirOctets(cle: Uint8Array, scelle: Uint8Array): Uint8Array {
  if (scelle.length <= LONGUEUR_NONCE) throw new Error('Image illisible');
  return avecLesPrecedentes(cle, (k) =>
    xchacha20poly1305(k, scelle.subarray(0, LONGUEUR_NONCE)).decrypt(
      scelle.subarray(LONGUEUR_NONCE),
    ),
  );
}

const LETTRES = Uint8Array.from(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',
  (c) => c.charCodeAt(0),
);
const EGAL = 61;

/**
 * Octets en base64, pour une image entière.
 *
 * `encoderBase64` ajoute lettre par lettre à une chaîne : parfait pour un
 * message, plusieurs centaines de milliers d'ajouts pour une photo.
 */
export function imageEnBase64(octets: Uint8Array): string {
  const lettres = new Uint8Array(Math.ceil(octets.length / 3) * 4);
  for (let i = 0, j = 0; i < octets.length; i += 3, j += 4) {
    const reste = octets.length - i;
    const bloc =
      (octets[i]! << 16) | ((octets[i + 1] ?? 0) << 8) | (octets[i + 2] ?? 0);
    lettres[j] = LETTRES[(bloc >> 18) & 63]!;
    lettres[j + 1] = LETTRES[(bloc >> 12) & 63]!;
    lettres[j + 2] = reste > 1 ? LETTRES[(bloc >> 6) & 63]! : EGAL;
    lettres[j + 3] = reste > 2 ? LETTRES[bloc & 63]! : EGAL;
  }
  const morceaux: string[] = [];
  for (let i = 0; i < lettres.length; i += 8192) {
    morceaux.push(String.fromCharCode(...lettres.subarray(i, i + 8192)));
  }
  return morceaux.join('');
}
