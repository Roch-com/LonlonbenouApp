import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { SorteSouvenir } from '@lonlonbenu/shared';
import type { ServiceMemoire } from './memoire.service.ts';
import type { ServicePhotos } from './photos.service.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  introuvable: 404,
  non_membre: 403,
  couple_dissocie: 410,
  donnees_invalides: 400,
  contenu_non_scelle: 400,
  photos_invalides: 400,
  photo_trop_lourde: 413,
  video_trop_lourde: 413,
  album_plein: 409,
  photos_indisponibles: 503,
};

const repondre = (motif: string | undefined) => CODES[motif ?? ''] ?? 400;

export function enregistrerRoutesMemoire(
  app: FastifyInstance,
  memoire: ServiceMemoire,
  photos: ServicePhotos,
  authentifier: preHandlerHookHandler,
): void {
  app.get(
    '/couples/:coupleId/souvenirs',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const resultat = await memoire.lister(
        coupleId,
        requete.identite!.partenaireId,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { souvenirs: resultat.souvenirs, photosPossibles: photos.disponible };
    },
  );

  app.post(
    '/couples/:coupleId/souvenirs',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as {
        sorte?: SorteSouvenir;
        jour?: string;
        contenuScelle?: string;
        photos?: unknown;
      };
      const ids = corps?.photos ?? [];
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
        return reponse.code(400).send({ motif: 'photos_invalides' });
      }
      if (!corps?.sorte || !corps.jour || !corps.contenuScelle) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await memoire.ajouter(
        coupleId,
        requete.identite!.partenaireId,
        corps.sorte,
        corps.jour,
        corps.contenuScelle,
        ids as string[],
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return reponse.code(201).send({ souvenir: resultat.souvenir });
    },
  );

  app.put(
    '/couples/:coupleId/souvenirs/:id',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, id } = requete.params as { coupleId: string; id: string };
      const corps = requete.body as
        { jour?: string; contenuScelle?: string; photos?: unknown } | undefined;
      const ids = corps?.photos;
      if (
        ids !== undefined &&
        (!Array.isArray(ids) || !ids.every((p) => typeof p === 'string'))
      ) {
        return reponse.code(400).send({ motif: 'photos_invalides' });
      }
      if (!corps?.jour || !corps.contenuScelle) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await memoire.modifier(
        coupleId,
        requete.identite!.partenaireId,
        id,
        corps.jour,
        corps.contenuScelle,
        ids as string[] | undefined,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { souvenir: resultat.souvenir };
    },
  );

  /**
   * Annonce une photo, ou une vidéo si `dureeS` est donnée. Rend les deux
   * adresses où déposer le fichier scellé et sa vignette.
   */
  app.post(
    '/couples/:coupleId/photos',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as
        { pleine?: number; vignette?: number; dureeS?: number } | undefined;
      const resultat = await photos.preparer(
        coupleId,
        requete.identite!.partenaireId,
        { pleine: corps?.pleine ?? 0, vignette: corps?.vignette ?? 0 },
        corps?.dureeS,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return reponse.code(201).send({ id: resultat.id, envoi: resultat.envoi });
    },
  );

  /**
   * Adresses de lecture, plusieurs à la fois : une requête par vignette
   * toucherait la limite de débit au premier album un peu garni.
   */
  app.get(
    '/couples/:coupleId/photos',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const { ids, taille, videos } = requete.query as {
        ids?: string;
        taille?: string;
        videos?: string;
      };
      const liste = String(ids ?? '')
        .split(',')
        .filter(Boolean);
      if (
        liste.length === 0 ||
        liste.length > 50 ||
        (taille !== 'pleine' && taille !== 'vignette')
      ) {
        return reponse.code(400).send({ motif: 'donnees_invalides' });
      }
      const resultat = await photos.liens(
        coupleId,
        requete.identite!.partenaireId,
        liste,
        taille,
        videos === '1',
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { liens: resultat.liens };
    },
  );

  app.delete(
    '/couples/:coupleId/souvenirs/:id',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, id } = requete.params as { coupleId: string; id: string };
      const resultat = await memoire.supprimer(
        coupleId,
        requete.identite!.partenaireId,
        id,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return reponse.code(204).send();
    },
  );
}
