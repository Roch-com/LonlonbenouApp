import type { FastifyInstance, FastifyReply, preHandlerHookHandler } from 'fastify';
import type { ServiceFinances } from './finances.service.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  introuvable: 404,
  non_membre: 403,
  couple_dissocie: 410,
  donnees_invalides: 400,
  champs_manquants: 400,
  contenu_non_scelle: 400,
  module_inactif: 409,
};

interface Issue {
  ok: boolean;
  motif?: string;
  discret?: boolean;
}

const MANQUE: Issue = { ok: false, motif: 'champs_manquants' };

/** Une facture entière, ou rien : elle se crée et se corrige d'un bloc. */
function lireFacture(brut: unknown) {
  const corps = (brut ?? {}) as {
    premiereEcheance?: string;
    periodicite?: string;
    contenuScelle?: string;
  };
  if (!corps.premiereEcheance || !corps.periodicite || !corps.contenuScelle) {
    return undefined;
  }
  return {
    premiereEcheance: corps.premiereEcheance,
    periodicite: corps.periodicite,
    contenuScelle: corps.contenuScelle,
  };
}

export function enregistrerRoutesFinances(
  app: FastifyInstance,
  finances: ServiceFinances,
  authentifier: preHandlerHookHandler,
  /** Dit à l'autre téléphone, s'il écoute, de relire. Jamais ce qui a changé. */
  prevenir: (coupleId: string, moiId: string) => Promise<void> = async () =>
    undefined,
): void {
  const RACINE = '/couples/:coupleId/finances';
  const options = { preHandler: authentifier };

  /** Répond, et prévient l'autre — sauf pour l'enveloppe d'une surprise. */
  async function conclure(
    reponse: FastifyReply,
    ids: { coupleId: string; moiId: string },
    issue: Issue,
    succes: { code: number; nom?: string },
  ) {
    if (!issue.ok) {
      return reponse
        .code(CODES[issue.motif ?? ''] ?? 400)
        .send({ motif: issue.motif });
    }
    if (!issue.discret) await prevenir(ids.coupleId, ids.moiId);
    if (!succes.nom) return reponse.code(succes.code).send();
    return reponse
      .code(succes.code)
      .send({
        [succes.nom]: (issue as unknown as Record<string, unknown>)[succes.nom],
      });
  }

  app.get(RACINE, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const resultat = await finances.lire(coupleId, requete.identite!.partenaireId);
    if (!resultat.ok) {
      return reponse
        .code(CODES[resultat.motif ?? ''] ?? 400)
        .send({ motif: resultat.motif });
    }
    return resultat.vue;
  });

  app.put(`${RACINE}/reglages`, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const moiId = requete.identite!.partenaireId;
    const corps = (requete.body ?? {}) as {
      actif?: boolean;
      devise?: string;
      reglesScellees?: string | null;
      budgetScelle?: string | null;
    };
    const issue = await finances.definirReglages(coupleId, moiId, corps);
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'reglages',
    });
  });

  // ---------------------------------------------------------------- dépenses

  app.post(`${RACINE}/depenses`, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const moiId = requete.identite!.partenaireId;
    const corps = (requete.body ?? {}) as { jour?: string; contenuScelle?: string };
    const issue =
      corps.jour && corps.contenuScelle
        ? await finances.ajouterDepense(
            coupleId,
            moiId,
            corps.jour,
            corps.contenuScelle,
          )
        : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 201,
      nom: 'depense',
    });
  });

  app.put(`${RACINE}/depenses/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const corps = (requete.body ?? {}) as { jour?: string; contenuScelle?: string };
    const issue =
      corps.jour && corps.contenuScelle
        ? await finances.modifierDepense(
            coupleId,
            moiId,
            id,
            corps.jour,
            corps.contenuScelle,
          )
        : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'depense',
    });
  });

  app.delete(`${RACINE}/depenses/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const issue = await finances.supprimerDepense(coupleId, moiId, id);
    return conclure(reponse, { coupleId, moiId }, issue, { code: 204 });
  });

  // ---------------------------------------------------------------- factures

  app.post(`${RACINE}/factures`, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const moiId = requete.identite!.partenaireId;
    const facture = lireFacture(requete.body);
    const issue = facture
      ? await finances.ajouterFacture(coupleId, moiId, facture)
      : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 201,
      nom: 'facture',
    });
  });

  app.put(`${RACINE}/factures/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const facture = lireFacture(requete.body);
    const issue = facture
      ? await finances.modifierFacture(coupleId, moiId, id, facture)
      : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'facture',
    });
  });

  for (const [chemin, agir] of [
    ['arreter', finances.arreterFacture],
    ['reprendre', finances.reprendreFacture],
  ] as const) {
    app.post(
      `${RACINE}/factures/:id/${chemin}`,
      options,
      async (requete, reponse) => {
        const { coupleId, id } = requete.params as { coupleId: string; id: string };
        const moiId = requete.identite!.partenaireId;
        const issue = await agir(coupleId, moiId, id);
        return conclure(reponse, { coupleId, moiId }, issue, {
          code: 200,
          nom: 'facture',
        });
      },
    );
  }

  app.delete(`${RACINE}/factures/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const issue = await finances.supprimerFacture(coupleId, moiId, id);
    return conclure(reponse, { coupleId, moiId }, issue, { code: 204 });
  });

  // -------------------------------------------------------------- enveloppes

  app.put(`${RACINE}/budgets/:projetId`, options, async (requete, reponse) => {
    const { coupleId, projetId } = requete.params as {
      coupleId: string;
      projetId: string;
    };
    const moiId = requete.identite!.partenaireId;
    const corps = (requete.body ?? {}) as { montantScelle?: string };
    const issue = corps.montantScelle
      ? await finances.definirBudget(coupleId, moiId, projetId, corps.montantScelle)
      : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'budget',
    });
  });

  app.delete(`${RACINE}/budgets/:projetId`, options, async (requete, reponse) => {
    const { coupleId, projetId } = requete.params as {
      coupleId: string;
      projetId: string;
    };
    const moiId = requete.identite!.partenaireId;
    const issue = await finances.supprimerBudget(coupleId, moiId, projetId);
    return conclure(reponse, { coupleId, moiId }, issue, { code: 204 });
  });
}
