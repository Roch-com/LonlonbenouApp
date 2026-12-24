import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type { RefusPresence, ServicePresence } from './presence.service.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  introuvable: 404,
  non_membre: 403,
  pas_lauteur: 403,
  couple_dissocie: 410,
};

/** Retirer ce qu'on a partagé de soi : statut, humeur, check-in. */
export function enregistrerRetraitsPresence(
  app: FastifyInstance,
  presence: ServicePresence,
  authentifier: preHandlerHookHandler,
): void {
  const retrait = (
    chemin: string,
    geste: (
      coupleId: string,
      moiId: string,
      id: string,
    ) => Promise<{ ok: boolean; motif?: RefusPresence }>,
  ) =>
    app.delete(
      `/couples/:coupleId/presence/${chemin}`,
      { preHandler: authentifier },
      async (requete, reponse) => {
        const { coupleId, id = '' } = requete.params as {
          coupleId: string;
          id?: string;
        };
        const resultat = await geste(coupleId, requete.identite!.partenaireId, id);
        if (!resultat.ok) {
          return reponse
            .code(CODES[resultat.motif ?? ''] ?? 400)
            .send({ motif: resultat.motif });
        }
        return reponse.code(204).send();
      },
    );

  retrait('statut', presence.retirerStatut);
  retrait('humeur', presence.retirerHumeur);
  retrait('check-ins/:id', presence.supprimerCheckIn);
}
