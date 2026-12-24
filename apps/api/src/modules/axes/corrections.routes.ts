import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { CorrectionAxe, ServiceAxes } from './axes.service.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  axe_introuvable: 404,
  non_membre: 403,
  partage_inactif: 403,
  pas_lauteur: 403,
  couple_dissocie: 410,
  donnees_invalides: 400,
  miroir_ouvert: 409,
};

const repondre = (motif: string | undefined) => CODES[motif ?? ''] ?? 400;

/** Corriger, retirer, supprimer. Le reste des routes d'axes est dans `serveur.ts`. */
export function enregistrerCorrectionsAxes(
  app: FastifyInstance,
  axes: ServiceAxes,
  authentifier: preHandlerHookHandler,
): void {
  app.put(
    '/couples/:coupleId/axes/:axeId',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, axeId } = requete.params as {
        coupleId: string;
        axeId: string;
      };
      const { theme, titre, importance } = (requete.body ?? {}) as CorrectionAxe;
      if (titre !== undefined && typeof titre !== 'string') {
        return reponse.code(400).send({ motif: 'donnees_invalides' });
      }
      const resultat = await axes.modifier(
        coupleId,
        requete.identite!.partenaireId,
        axeId,
        { theme, titre, importance },
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { axe: resultat.axe };
    },
  );

  // Un `axe` nul dit qu'il n'existe plus ; présent, il attend l'autre.
  for (const [chemin, geste] of [
    ['', axes.supprimer],
    ['/suppression', axes.garder],
    ['/contribution', axes.retirerSaPart],
  ] as const) {
    app.delete(
      `/couples/:coupleId/axes/:axeId${chemin}`,
      { preHandler: authentifier },
      async (requete, reponse) => {
        const { coupleId, axeId } = requete.params as {
          coupleId: string;
          axeId: string;
        };
        const resultat = await geste(
          coupleId,
          requete.identite!.partenaireId,
          axeId,
        );
        if (!resultat.ok) {
          return reponse
            .code(repondre(resultat.motif))
            .send({ motif: resultat.motif });
        }
        return { axe: resultat.axe ?? null };
      },
    );
  }
}
