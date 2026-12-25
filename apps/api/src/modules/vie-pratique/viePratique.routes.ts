import type { FastifyInstance, FastifyReply, preHandlerHookHandler } from 'fastify';
import type {
  CategorieEvenement,
  CategorieProjet,
  CategorieSortie,
  Repetition,
} from '@lonlonbenu/shared';
import type {
  BrouillonEvenement,
  ModificationsInitiative,
  ModificationsJalon,
  ModificationsProjet,
  ServiceViePratique,
} from './viePratique.service.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  introuvable: 404,
  non_membre: 403,
  couple_dissocie: 410,
  donnees_invalides: 400,
  champs_manquants: 400,
  etat_incompatible: 409,
};

interface Issue {
  ok: boolean;
  motif?: string;
  valeur?: unknown;
  discret?: boolean;
}

/** `null` et chaîne vide valent « rien » : c'est ce qu'envoie un champ vidé. */
const ouRien = <T>(valeur: T | null | undefined | ''): T | undefined =>
  valeur === null || valeur === '' ? undefined : valeur;

/** Le corps d'un événement, à la création comme à la correction. */
function lireEvenement(brut: unknown): BrouillonEvenement | undefined {
  const corps = (brut ?? {}) as {
    titre?: string;
    categorie?: CategorieEvenement;
    debut?: string;
    fin?: string | null;
    journeeEntiere?: boolean;
    lieu?: string | null;
    note?: string | null;
    rappelHeures?: number | null;
    repetition?: Repetition | null;
  };
  if (!corps.titre || !corps.categorie || !corps.debut) return undefined;
  return {
    titre: corps.titre,
    categorie: corps.categorie,
    debut: corps.debut,
    fin: ouRien(corps.fin),
    journeeEntiere: corps.journeeEntiere ?? false,
    lieu: ouRien(corps.lieu),
    note: ouRien(corps.note),
    rappelHeures: ouRien(corps.rappelHeures),
    repetition: ouRien(corps.repetition),
  };
}

export function enregistrerRoutesViePratique(
  app: FastifyInstance,
  service: ServiceViePratique,
  authentifier: preHandlerHookHandler,
  /** Dit à l'autre téléphone, s'il écoute, de relire. Jamais ce qui a changé. */
  prevenir: (coupleId: string, moiId: string) => Promise<void> = async () =>
    undefined,
): void {
  const RACINE = '/couples/:coupleId/vie-pratique';
  const options = { preHandler: authentifier };

  /**
   * Répond, et prévient l'autre si le changement le regarde. Une surprise
   * encore cachée ne déclenche rien : un téléphone qui se rafraîchit sans que
   * rien n'ait changé dirait déjà qu'il se prépare quelque chose.
   */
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
    return succes.nom
      ? reponse.code(succes.code).send({ [succes.nom]: issue.valeur })
      : reponse.code(succes.code).send();
  }

  const MANQUE: Issue = { ok: false, motif: 'champs_manquants' };

  /** Tout le pôle en une lecture : les trois modules vont ensemble à l'écran. */
  app.get(RACINE, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const resultat = await service.lire(coupleId, requete.identite!.partenaireId);
    if (!resultat.ok) {
      return reponse
        .code(CODES[resultat.motif ?? ''] ?? 400)
        .send({ motif: resultat.motif });
    }
    return resultat.valeur;
  });

  // ------------------------------------------------------------------ agenda

  app.post(`${RACINE}/evenements`, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const moiId = requete.identite!.partenaireId;
    const brouillon = lireEvenement(requete.body);
    const issue = brouillon
      ? await service.ajouterEvenement(coupleId, moiId, brouillon)
      : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 201,
      nom: 'evenement',
    });
  });

  app.put(`${RACINE}/evenements/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const brouillon = lireEvenement(requete.body);
    const issue = brouillon
      ? await service.modifierEvenement(coupleId, moiId, id, brouillon)
      : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'evenement',
    });
  });

  app.delete(`${RACINE}/evenements/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const issue = await service.supprimerEvenement(coupleId, moiId, id);
    return conclure(reponse, { coupleId, moiId }, issue, { code: 204 });
  });

  // Une seule date d'une série. POST et non PUT : il en naît un événement.
  const UNE_DATE = `${RACINE}/evenements/:id/dates/:jour`;
  type IdsDate = { coupleId: string; id: string; jour: string };

  app.post(UNE_DATE, options, async (requete, reponse) => {
    const { coupleId, id, jour } = requete.params as IdsDate;
    const moiId = requete.identite!.partenaireId;
    const brouillon = lireEvenement(requete.body);
    const issue = brouillon
      ? await service.modifierUneDate(coupleId, moiId, id, jour, brouillon)
      : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 201,
      nom: 'evenement',
    });
  });

  app.delete(UNE_DATE, options, async (requete, reponse) => {
    const { coupleId, id, jour } = requete.params as IdsDate;
    const moiId = requete.identite!.partenaireId;
    const issue = await service.supprimerUneDate(coupleId, moiId, id, jour);
    return conclure(reponse, { coupleId, moiId }, issue, { code: 204 });
  });

  // ----------------------------------------------------------------- projets

  app.post(`${RACINE}/projets`, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const moiId = requete.identite!.partenaireId;
    const corps = (requete.body ?? {}) as {
      titre?: string;
      intention?: string | null;
      revelerLe?: string | null;
      categorie?: CategorieProjet | null;
      echeance?: string | null;
    };
    const issue = corps.titre
      ? await service.creerProjet(
          coupleId,
          moiId,
          corps.titre,
          ouRien(corps.intention),
          ouRien(corps.revelerLe),
          ouRien(corps.categorie),
          ouRien(corps.echeance),
        )
      : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 201,
      nom: 'projet',
    });
  });

  app.put(`${RACINE}/projets/:projetId`, options, async (requete, reponse) => {
    const { coupleId, projetId } = requete.params as {
      coupleId: string;
      projetId: string;
    };
    const moiId = requete.identite!.partenaireId;
    const issue = await service.modifierProjet(
      coupleId,
      moiId,
      projetId,
      (requete.body ?? {}) as ModificationsProjet,
    );
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'projet',
    });
  });

  app.delete(`${RACINE}/projets/:projetId`, options, async (requete, reponse) => {
    const { coupleId, projetId } = requete.params as {
      coupleId: string;
      projetId: string;
    };
    const moiId = requete.identite!.partenaireId;
    const issue = await service.supprimerProjet(coupleId, moiId, projetId);
    return conclure(reponse, { coupleId, moiId }, issue, { code: 204 });
  });

  app.put(
    `${RACINE}/projets/:projetId/archive`,
    options,
    async (requete, reponse) => {
      const { coupleId, projetId } = requete.params as {
        coupleId: string;
        projetId: string;
      };
      const moiId = requete.identite!.partenaireId;
      const corps = requete.body as { archive?: boolean };
      const issue =
        typeof corps?.archive === 'boolean'
          ? await service.archiverProjet(coupleId, moiId, projetId, corps.archive)
          : MANQUE;
      return conclure(reponse, { coupleId, moiId }, issue, {
        code: 200,
        nom: 'projet',
      });
    },
  );

  app.post(
    `${RACINE}/projets/:projetId/jalons`,
    options,
    async (requete, reponse) => {
      const { coupleId, projetId } = requete.params as {
        coupleId: string;
        projetId: string;
      };
      const moiId = requete.identite!.partenaireId;
      const corps = (requete.body ?? {}) as {
        titre?: string;
        echeance?: string | null;
        assigneA?: string | null;
      };
      const issue = corps.titre
        ? await service.ajouterJalon(
            coupleId,
            moiId,
            projetId,
            corps.titre,
            ouRien(corps.echeance),
            ouRien(corps.assigneA),
          )
        : MANQUE;
      return conclure(reponse, { coupleId, moiId }, issue, {
        code: 201,
        nom: 'projet',
      });
    },
  );

  interface CheminJalon {
    coupleId: string;
    projetId: string;
    jalonId: string;
  }
  const JALON = `${RACINE}/projets/:projetId/jalons/:jalonId`;

  // Sans corps, on bascule : c'est ce qu'envoient les applications installées.
  app.put(JALON, options, async (requete, reponse) => {
    const { coupleId, projetId, jalonId } = requete.params as CheminJalon;
    const moiId = requete.identite!.partenaireId;
    const fait = (requete.body as { fait?: unknown } | undefined)?.fait;
    const issue = await service.cocherJalon(
      coupleId,
      moiId,
      projetId,
      jalonId,
      typeof fait === 'boolean' ? fait : undefined,
    );
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'projet',
    });
  });

  app.put(`${JALON}/contenu`, options, async (requete, reponse) => {
    const { coupleId, projetId, jalonId } = requete.params as CheminJalon;
    const moiId = requete.identite!.partenaireId;
    const issue = await service.modifierJalon(
      coupleId,
      moiId,
      projetId,
      jalonId,
      (requete.body ?? {}) as ModificationsJalon,
    );
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'projet',
    });
  });

  app.put(`${JALON}/rang`, options, async (requete, reponse) => {
    const { coupleId, projetId, jalonId } = requete.params as CheminJalon;
    const moiId = requete.identite!.partenaireId;
    const sens = (requete.body as { sens?: unknown } | undefined)?.sens;
    const issue =
      sens === 'haut' || sens === 'bas'
        ? await service.deplacerJalon(coupleId, moiId, projetId, jalonId, sens)
        : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'projet',
    });
  });

  app.delete(JALON, options, async (requete, reponse) => {
    const { coupleId, projetId, jalonId } = requete.params as CheminJalon;
    const moiId = requete.identite!.partenaireId;
    const issue = await service.supprimerJalon(coupleId, moiId, projetId, jalonId);
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 200,
      nom: 'projet',
    });
  });

  // ------------------------------------------------------------- initiatives

  app.post(`${RACINE}/initiatives`, options, async (requete, reponse) => {
    const { coupleId } = requete.params as { coupleId: string };
    const moiId = requete.identite!.partenaireId;
    const corps = (requete.body ?? {}) as {
      titre?: string;
      categorie?: CategorieSortie;
    };
    const issue =
      corps.titre && corps.categorie
        ? await service.proposerInitiative(
            coupleId,
            moiId,
            corps.titre,
            corps.categorie,
          )
        : MANQUE;
    return conclure(reponse, { coupleId, moiId }, issue, {
      code: 201,
      nom: 'initiative',
    });
  });

  app.put(`${RACINE}/initiatives/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const corps = (requete.body ?? {}) as ModificationsInitiative & {
      action?: 'programmer' | 'vivre' | 'modifier' | 'deprogrammer' | 'rouvrir';
      prevuePour?: string;
    };

    const agir = (): Promise<Issue> | Issue => {
      switch (corps.action) {
        case 'programmer':
          return service.programmerInitiative(
            coupleId,
            moiId,
            id,
            corps.prevuePour ?? '',
          );
        case 'vivre':
          return service.vivreInitiative(
            coupleId,
            moiId,
            id,
            ouRien(corps.souvenir),
          );
        case 'modifier':
          return service.modifierInitiative(coupleId, moiId, id, corps);
        case 'deprogrammer':
          return service.deprogrammerInitiative(coupleId, moiId, id);
        case 'rouvrir':
          return service.rouvrirInitiative(coupleId, moiId, id);
        default:
          return { ok: false, motif: 'donnees_invalides' };
      }
    };
    return conclure(reponse, { coupleId, moiId }, await agir(), {
      code: 200,
      nom: 'initiative',
    });
  });

  app.delete(`${RACINE}/initiatives/:id`, options, async (requete, reponse) => {
    const { coupleId, id } = requete.params as { coupleId: string; id: string };
    const moiId = requete.identite!.partenaireId;
    const issue = await service.supprimerInitiative(coupleId, moiId, id);
    return conclure(reponse, { coupleId, moiId }, issue, { code: 204 });
  });
}
