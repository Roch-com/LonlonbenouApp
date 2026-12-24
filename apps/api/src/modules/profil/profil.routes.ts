import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { CanalTempsReel } from '../../temps-reel/canal.ts';
import type { ServiceProfil } from './profil.service.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  introuvable: 404,
  non_membre: 403,
  couple_dissocie: 410,
  portrait_trop_lourd: 413,
};

const repondre = (motif: string) => CODES[motif] ?? 400;

/** Absent, effacé ou une chaîne : rien d'autre n'est accepté. */
const texteOuVide = (v: unknown): v is string | null | undefined =>
  v === undefined || v === null || typeof v === 'string';

/**
 * Les écritures visent `/profils/moi` : il n'existe pas d'adresse pour modifier
 * le profil de l'autre.
 */
export function enregistrerRoutesProfil(
  app: FastifyInstance,
  profil: ServiceProfil,
  authentifier: preHandlerHookHandler,
  canal: CanalTempsReel,
  partenaireOppose: (
    coupleId: string,
    moiId: string,
  ) => Promise<string | undefined>,
): void {
  /**
   * L'autre téléphone, s'il écoute, relit le profil. Pas de notification : un
   * nouveau portrait se découvre, il n'interrompt personne.
   */
  const prevenir = async (coupleId: string, moiId: string): Promise<void> => {
    const autreId = await partenaireOppose(coupleId, moiId);
    if (autreId) canal.pousser(autreId, { sorte: 'profil', coupleId });
  };

  app.get(
    '/couples/:coupleId/profils',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const resultat = await profil.lire(coupleId, requete.identite!.partenaireId);
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return {
        profils: resultat.profils,
        ...(resultat.couvertureVersion
          ? { couvertureVersion: resultat.couvertureVersion }
          : {}),
      };
    },
  );

  /** Le portrait à part : il ne se demande que si sa version a changé. */
  app.get(
    '/couples/:coupleId/profils/:partenaireId/photo',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, partenaireId } = requete.params as {
        coupleId: string;
        partenaireId: string;
      };
      const resultat = await profil.photo(
        coupleId,
        requete.identite!.partenaireId,
        partenaireId,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return resultat.photo;
    },
  );

  app.put(
    '/couples/:coupleId/profils/moi',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const { prenom, anniversaireScelle, motScelle } = (requete.body ??
        {}) as Record<string, unknown>;
      if (
        (prenom !== undefined && typeof prenom !== 'string') ||
        !texteOuVide(anniversaireScelle) ||
        !texteOuVide(motScelle)
      ) {
        return reponse.code(400).send({ motif: 'donnees_invalides' });
      }

      const moiId = requete.identite!.partenaireId;
      const resultat = await profil.modifier(coupleId, moiId, {
        prenom,
        anniversaireScelle,
        motScelle,
      });
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      await prevenir(coupleId, moiId);
      return reponse.code(204).send();
    },
  );

  app.put(
    '/couples/:coupleId/profils/moi/photo',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const { photoScellee } = (requete.body ?? {}) as { photoScellee?: unknown };
      if (typeof photoScellee !== 'string') {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const moiId = requete.identite!.partenaireId;
      const resultat = await profil.definirPhoto(coupleId, moiId, photoScellee);
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      await prevenir(coupleId, moiId);
      return { version: resultat.version };
    },
  );

  app.delete(
    '/couples/:coupleId/profils/moi/photo',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const moiId = requete.identite!.partenaireId;
      const resultat = await profil.retirerPhoto(coupleId, moiId);
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      await prevenir(coupleId, moiId);
      return reponse.code(204).send();
    },
  );

  /** La photo du couple. Une adresse, sans nom dedans : elle est aux deux. */
  app.get(
    '/couples/:coupleId/couverture',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const resultat = await profil.couverture(
        coupleId,
        requete.identite!.partenaireId,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return resultat.photo;
    },
  );

  app.put(
    '/couples/:coupleId/couverture',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const { photoScellee } = (requete.body ?? {}) as { photoScellee?: unknown };
      if (typeof photoScellee !== 'string') {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const moiId = requete.identite!.partenaireId;
      const resultat = await profil.definirCouverture(
        coupleId,
        moiId,
        photoScellee,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      await prevenir(coupleId, moiId);
      return { version: resultat.version };
    },
  );

  app.delete(
    '/couples/:coupleId/couverture',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const moiId = requete.identite!.partenaireId;
      const resultat = await profil.retirerCouverture(coupleId, moiId);
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      await prevenir(coupleId, moiId);
      return reponse.code(204).send();
    },
  );
}
