/**
 * Pôle ⑤ — photos de l'album, côté serveur (§8.15).
 *
 * ## L'ordre des choses
 *
 * Le téléphone annonce une photo et son poids, reçoit deux adresses, y dépose
 * l'image scellée, puis enregistre le souvenir qui la porte. Une photo dont le
 * souvenir n'est jamais venu — réseau coupé en route — est détruite le
 * lendemain.
 *
 * ## Symétrique, comme l'album
 *
 * Les deux voient les mêmes photos dans les mêmes conditions, et retirer un
 * souvenir retire ses images pour les deux.
 *
 * ## Effacer pour de bon
 *
 * La ligne n'est oubliée qu'une fois l'image détruite. Si Cloudflare ne répond
 * pas, on recommence au passage suivant : une photo « supprimée » qui
 * traînerait encore quelque part serait un mensonge.
 */
import { randomUUID } from 'node:crypto';
import {
  DUREE_MAX_VIDEO_S,
  PHOTOS_PAR_SOUVENIR,
  POIDS_MAX_ALBUM,
  POIDS_MAX_PHOTO,
  POIDS_MAX_VIDEO,
  type PartenaireId,
  type TaillePhoto,
} from '@lonlonbenu/shared';
import type { Depot } from '../../domaine/depot.ts';
import type { StockagePhotos } from './stockagePhotos.ts';

export type RefusPhotos =
  | 'couple_introuvable'
  | 'non_membre'
  | 'couple_dissocie'
  | 'donnees_invalides'
  | 'photos_indisponibles'
  | 'photo_trop_lourde'
  | 'video_trop_lourde'
  | 'album_plein';

/** Au-delà, une photo sans souvenir est un envoi abandonné. */
const ABANDON_MS = 24 * 60 * 60_000;

export interface ServicePhotos {
  disponible: boolean;
  preparer(
    coupleId: string,
    auteurId: PartenaireId,
    poids: Record<TaillePhoto, number>,
    /** Présente pour une vidéo. */
    dureeS?: number,
  ): Promise<{
    ok: boolean;
    motif?: RefusPhotos;
    id?: string;
    envoi?: Record<TaillePhoto, string>;
  }>;
  liens(
    coupleId: string,
    lecteurId: PartenaireId,
    ids: readonly string[],
    taille: TaillePhoto,
    /**
     * Sans quoi les vidéos ne rendent que leur vignette : une application
     * d'avant les prendrait pour des photos et les téléchargerait en vain.
     */
    avecVideos?: boolean,
  ): Promise<{ ok: boolean; motif?: RefusPhotos; liens?: Record<string, string> }>;
  /**
   * Vrai si ces photos peuvent former l'image de ce souvenir : celles qu'il
   * porte déjà, et celles que cette personne vient de déposer.
   */
  rattachables(
    coupleId: string,
    auteurId: PartenaireId,
    ids: readonly string[],
    /** Absent : le souvenir n'existe pas encore. */
    souvenirId?: string,
  ): Promise<boolean>;
  /** Détruit ce qui doit l'être. Rend le nombre d'images disparues. */
  purger(maintenant?: Date): Promise<number>;
}

export function creerServicePhotos(
  depot: Depot,
  stockage?: StockagePhotos,
): ServicePhotos {
  async function refus(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<RefusPhotos | undefined> {
    const enregistrement = await depot.couples.parId(coupleId);
    if (!enregistrement) return 'couple_introuvable';
    if (enregistrement.dissocieLe) return 'couple_dissocie';
    return enregistrement.couple.partenaires.some((p) => p.id === lecteurId)
      ? undefined
      : 'non_membre';
  }

  const poidsValide = (poids: number) => Number.isInteger(poids) && poids > 0;

  return {
    disponible: !!stockage,

    async preparer(coupleId, auteurId, poids, dureeS) {
      const motif = await refus(coupleId, auteurId);
      if (motif) return { ok: false, motif };
      if (!stockage) return { ok: false, motif: 'photos_indisponibles' };
      if (!poidsValide(poids.pleine) || !poidsValide(poids.vignette)) {
        return { ok: false, motif: 'donnees_invalides' };
      }
      const video = dureeS !== undefined;
      if (video && !(poidsValide(dureeS) && dureeS <= DUREE_MAX_VIDEO_S)) {
        return { ok: false, motif: 'donnees_invalides' };
      }
      if (
        poids.pleine > (video ? POIDS_MAX_VIDEO : POIDS_MAX_PHOTO.pleine) ||
        poids.vignette > POIDS_MAX_PHOTO.vignette
      ) {
        return {
          ok: false,
          motif: video ? 'video_trop_lourde' : 'photo_trop_lourde',
        };
      }

      const octets = poids.pleine + poids.vignette;
      if ((await depot.photos.poids(coupleId)) + octets > POIDS_MAX_ALBUM) {
        return { ok: false, motif: 'album_plein' };
      }

      const id = randomUUID();
      await depot.photos.ajouter({
        id,
        coupleId,
        octets,
        ...(video ? { dureeS } : {}),
        creePar: auteurId,
        creeLe: new Date().toISOString(),
      });
      return {
        ok: true,
        id,
        envoi: {
          pleine: stockage.lienDepot(id, 'pleine', poids.pleine),
          vignette: stockage.lienDepot(id, 'vignette', poids.vignette),
        },
      };
    },

    async liens(coupleId, lecteurId, ids, taille, avecVideos = false) {
      const motif = await refus(coupleId, lecteurId);
      if (motif) return { ok: false, motif };
      if (!stockage) return { ok: false, motif: 'photos_indisponibles' };

      // Seules les photos de ce couple reviennent ; les autres sont tues, sans
      // dire si elles existent.
      const photos = await depot.photos.parIds(coupleId, ids);
      return {
        ok: true,
        liens: Object.fromEntries(
          photos
            .filter((p) => taille === 'vignette' || avecVideos || !p.dureeS)
            .map((p) => [p.id, stockage.lienLecture(p.id, taille)]),
        ),
      };
    },

    async rattachables(coupleId, auteurId, ids, souvenirId) {
      if (ids.length === 0) return true;
      if (ids.length > PHOTOS_PAR_SOUVENIR || new Set(ids).size !== ids.length) {
        return false;
      }
      const photos = await depot.photos.parIds(coupleId, ids);
      return (
        photos.length === ids.length &&
        photos.every((p) =>
          p.souvenirId ? p.souvenirId === souvenirId : p.creePar === auteurId,
        )
      );
    },

    async purger(maintenant = new Date()) {
      if (!stockage) return 0;
      const abandon = new Date(maintenant.getTime() - ABANDON_MS).toISOString();
      const detruites: string[] = [];
      for (const { id } of await depot.photos.aDetruire(abandon)) {
        try {
          await stockage.detruire(id);
          detruites.push(id);
        } catch (erreur) {
          console.warn('[photos] destruction reportée', (erreur as Error).message);
        }
      }
      if (detruites.length > 0) await depot.photos.oublier(detruites);
      return detruites.length;
    },
  };
}
