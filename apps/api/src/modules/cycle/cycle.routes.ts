import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import type {
  Intensite,
  JourneeCycle,
  NiveauCycle,
  OuvertureCycle,
  TypeSymptome,
} from '@lonlonbenu/shared';
import type { ServiceCycle } from './cycle.service.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  introuvable: 404,
  non_membre: 403,
  couple_dissocie: 410,
  cycle_non_declare: 409,
  pas_la_porteuse: 403,
  niveau_indisponible: 409,
  donnees_invalides: 400,
  date_future: 400,
  regles_trop_longues: 400,
  regles_en_double: 409,
};

const repondre = (motif: string | undefined) => CODES[motif ?? ''] ?? 400;

export function enregistrerRoutesCycle(
  app: FastifyInstance,
  cycle: ServiceCycle,
  authentifier: preHandlerHookHandler,
): void {
  /**
   * Lecture. La forme de la réponse dépend de qui demande : la personne
   * concernée reçoit son cycle, l'autre reçoit la projection de
   * `vuePartenaire` — jamais la donnée brute.
   */
  app.get(
    '/couples/:coupleId/cycle',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const { jour } = requete.query as { jour?: string };
      const resultat = await cycle.lire(
        coupleId,
        requete.identite!.partenaireId,
        jour,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return resultat.vue;
    },
  );

  /** Déclarer qui suit un cycle. Verrouillé dès que quelqu'un est désigné. */
  app.put(
    '/couples/:coupleId/cycle/porteuse',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as { porteuseId?: string };
      if (!corps?.porteuseId) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.declarer(
        coupleId,
        requete.identite!.partenaireId,
        corps.porteuseId,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { partage: resultat.partage };
    },
  );

  app.put(
    '/couples/:coupleId/cycle/ouvertures/:ouverture',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, ouverture } = requete.params as {
        coupleId: string;
        ouverture: OuvertureCycle;
      };
      const corps = requete.body as { actif?: boolean };
      if (typeof corps?.actif !== 'boolean') {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.definirOuverture(
        coupleId,
        requete.identite!.partenaireId,
        ouverture,
        corps.actif,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { partage: resultat.partage };
    },
  );

  app.put(
    '/couples/:coupleId/cycle/desir-enfant',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as { actif?: boolean };
      if (typeof corps?.actif !== 'boolean') {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.definirDesirEnfant(
        coupleId,
        requete.identite!.partenaireId,
        corps.actif,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { partage: resultat.partage };
    },
  );

  app.put(
    '/couples/:coupleId/cycle/rappels',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as { actif?: boolean };
      if (typeof corps?.actif !== 'boolean') {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.definirRappels(
        coupleId,
        requete.identite!.partenaireId,
        corps.actif,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { partage: resultat.partage };
    },
  );

  /** Arrêter le suivi : tout est effacé, et rien n'est annoncé à l'autre. */
  app.delete(
    '/couples/:coupleId/cycle',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const resultat = await cycle.arreter(
        coupleId,
        requete.identite!.partenaireId,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return reponse.code(204).send();
    },
  );

  /** Remplace la journée entière : un champ absent est un champ retiré. */
  app.put(
    '/couples/:coupleId/cycle/journees/:date',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, date } = requete.params as {
        coupleId: string;
        date: string;
      };
      const corps = (requete.body ?? {}) as Omit<JourneeCycle, 'date'>;
      const resultat = await cycle.noterJournee(
        coupleId,
        requete.identite!.partenaireId,
        { ...corps, date },
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { enregistre: true };
    },
  );

  app.put(
    '/couples/:coupleId/cycle/duree',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as { duree?: number | null };

      // `null` explicite = revenir au calcul observé. L'absence du champ est
      // une requête mal formée, pas une demande d'effacement : confondre les
      // deux effacerait un réglage sur un simple corps vide.
      if (corps === undefined || !('duree' in (corps ?? {}))) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.definirDuree(
        coupleId,
        requete.identite!.partenaireId,
        corps.duree ?? undefined,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { partage: resultat.partage };
    },
  );

  app.put(
    '/couples/:coupleId/cycle/niveau',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as { niveau?: NiveauCycle };
      if (!corps?.niveau) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.definirNiveau(
        coupleId,
        requete.identite!.partenaireId,
        corps.niveau,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { partage: resultat.partage };
    },
  );

  app.post(
    '/couples/:coupleId/cycle/regles',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as { debutLe?: string; finLe?: string };
      if (!corps?.debutLe) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.enregistrerRegles(
        coupleId,
        requete.identite!.partenaireId,
        corps.debutLe,
        corps.finLe,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return reponse.code(201).send({ enregistre: true });
    },
  );

  app.put(
    '/couples/:coupleId/cycle/regles/:id',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, id } = requete.params as { coupleId: string; id: string };
      const corps = requete.body as { debutLe?: string; finLe?: string | null };
      if (!corps?.debutLe) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.modifierRegles(
        coupleId,
        requete.identite!.partenaireId,
        id,
        corps.debutLe,
        corps.finLe ?? undefined,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { enregistre: true };
    },
  );

  app.delete(
    '/couples/:coupleId/cycle/regles/:id',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, id } = requete.params as { coupleId: string; id: string };
      const resultat = await cycle.supprimerRegles(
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

  app.post(
    '/couples/:coupleId/cycle/symptomes',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as {
        date?: string;
        type?: TypeSymptome;
        intensite?: Intensite;
        note?: string;
      };
      if (!corps?.date || !corps.type || !corps.intensite) {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const resultat = await cycle.noterSymptome(
        coupleId,
        requete.identite!.partenaireId,
        corps.date,
        corps.type,
        corps.intensite,
        corps.note,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return reponse.code(201).send({ enregistre: true });
    },
  );

  app.delete(
    '/couples/:coupleId/cycle/symptomes/:id',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, id } = requete.params as { coupleId: string; id: string };
      const resultat = await cycle.retirerSymptome(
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
