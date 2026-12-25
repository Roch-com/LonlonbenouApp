/**
 * Canal de signalisation des appels.
 *
 * ## Pourquoi un WebSocket ici, et nulle part ailleurs
 *
 * Le reste de l'application se contente de sondages HTTP, et c'est très bien
 * pour des messages : quatre secondes de retard sur une phrase écrite ne se
 * remarquent pas. Un appel, si. Les chemins réseau candidats arrivent par
 * rafales pendant les deux premières secondes, et un sondage les perdrait.
 *
 * ## Ce qui transite
 *
 * Des enveloppes scellées, relayées sans être lues. Ce serveur connaît
 * l'existence d'un appel, ses deux participants et sa durée ; ni le son, ni
 * l'image, ni les empreintes qui les protègent.
 *
 * ## Le routage est explicite, jamais deviné
 *
 * Chaque signal est adressé au partenaire résolu depuis le couple. Une
 * première version poussait « à tous les sockets ouverts sauf le mien » pour
 * les fins d'appel : c'était une fuite vers les autres couples connectés au
 * même serveur.
 */

import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import {
  DUREE_SONNERIE_S,
  type RaisonFin,
  type SignalAppel,
  type SorteAppel,
} from '@lonlonbenu/shared';
import type { ServeurAutorisation } from '../../securite/oauth/serveurAutorisation.ts';
import type { CanalTempsReel } from '../../temps-reel/canal.ts';
import type { ServiceAppels } from './appels.service.ts';
import type { RelaisAppels } from './relais.ts';

const CODES: Record<string, number> = {
  couple_introuvable: 404,
  introuvable: 404,
  non_membre: 403,
  pas_pour_moi: 403,
  couple_dissocie: 410,
  occupe: 409,
  etat_invalide: 409,
  charge_non_scellee: 400,
};

const repondre = (motif: string | undefined) => CODES[motif ?? ''] ?? 400;

/** Sous le seuil de fermeture des intermédiaires, qui tourne autour d'une minute. */
const BATTEMENT_MS = 25_000;

export function enregistrerRoutesAppels(
  app: FastifyInstance,
  appels: ServiceAppels,
  autorisation: ServeurAutorisation,
  authentifier: preHandlerHookHandler,
  canal: CanalTempsReel,
  /** Prévient un téléphone dont l'application est fermée. */
  signalerAppel: (partenaireId: string) => Promise<void> = async () => undefined,
  relais?: RelaisAppels,
): void {
  const pousser = (partenaireId: string, charge: unknown) =>
    canal.pousser(partenaireId, charge);

  /**
   * Personne n'a décroché : l'appel se clôt chez les deux.
   *
   * Sans cela, l'appelant gardait « Sonnerie… » et son micro ouvert jusqu'à
   * raccrocher lui-même. Une seconde de plus que la sonnerie, pour qu'elle
   * soit bien périmée quand on la balaie.
   */
  const sonneries = new Set<ReturnType<typeof setTimeout>>();
  app.addHook('onClose', async () => sonneries.forEach(clearTimeout));
  const armerLaFin = () => {
    const minuterie = setTimeout(
      () => {
        sonneries.delete(minuterie);
        for (const fini of appels.balayerLesSonneries()) {
          const { appel, coupleId, destinataireId } = fini;
          for (const qui of [appel.appelantId, destinataireId]) {
            pousser(qui, { sorte: 'fin', appel, coupleId });
          }
        }
      },
      (DUREE_SONNERIE_S + 1) * 1000,
    );
    minuterie.unref();
    sonneries.add(minuterie);
  };

  app.get('/appels/signal', { websocket: true }, async (socket, requete) => {
    // Le jeton passe en paramètre de requête : les en-têtes ne traversent pas
    // la poignée de main WebSocket depuis React Native.
    const { jeton } = requete.query as { jeton?: string };
    const identite = jeton ? await autorisation.verifierAcces(jeton) : undefined;
    if (!identite) {
      socket.close(4401, 'non_authentifie');
      return;
    }

    const moi = identite.partenaireId;
    canal.attacher(moi, socket);

    // On ouvre peut-être l'application parce que ça sonne.
    const enAttente = appels.quiSonnePour(moi);
    if (enAttente) {
      pousser(moi, {
        sorte: 'sonne',
        appel: enAttente.appel,
        coupleId: enAttente.coupleId,
      });
    }

    /**
     * Battement côté serveur.
     *
     * Les intermédiaires ferment un WebSocket silencieux au bout d'une minute
     * environ, et un socket mort dont personne ne le sait est pire qu'un
     * socket fermé : le serveur croit pouvoir pousser, et l'appel ne sonne
     * nulle part. Le `ping` du protocole vérifie le lien sans charge utile.
     */
    const coeur = setInterval(() => {
      if (socket.readyState !== socket.OPEN) return;
      try {
        socket.ping();
      } catch {
        // Rompu : `close` suivra et détachera.
      }
    }, BATTEMENT_MS);

    socket.on('close', () => {
      clearInterval(coeur);
      canal.detacher(moi, socket);
    });

    // L'un après l'autre : traités de front, un chemin réseau doublait
    // l'offre qui l'annonce, et l'autre téléphone le refusait.
    let precedent: Promise<void> = Promise.resolve();
    socket.on('message', (brut: Buffer) => {
      const relayer = async () => {
        let signal: SignalAppel & { coupleId?: string };
        try {
          signal = JSON.parse(brut.toString()) as SignalAppel & {
            coupleId?: string;
          };
        } catch {
          return;
        }
        // Le battement du téléphone ne demande rien : le recevoir suffit à
        // tenir le lien ouvert de bout en bout.
        if ((signal as { sorte?: string }).sorte === 'battement') return;
        if (!signal?.coupleId || !signal.appelId) return;

        // Le destinataire est résolu avant toute action : c'est lui, et
        // personne d'autre, qui recevra le signal.
        const destinataireId = await appels.partenaireOppose(signal.coupleId, moi);
        if (!destinataireId) return;

        if (signal.sorte === 'fin') {
          const resultat = await appels.terminer(
            signal.coupleId,
            moi,
            signal.appelId,
            signal.raison,
          );
          if (resultat.ok && resultat.appel) {
            pousser(destinataireId, {
              sorte: 'fin',
              appel: resultat.appel,
              coupleId: signal.coupleId,
            });
          }
          return;
        }

        // Pour tout le reste, le service vérifie que l'appel est vivant et que
        // la charge a bien la forme d'une enveloppe scellée.
        const relais = await appels.autoriserRelais(
          signal.coupleId,
          moi,
          signal.appelId,
          signal.charge,
        );
        if (!relais.ok) return;

        pousser(destinataireId, { ...signal, de: moi });
      };
      precedent = precedent.then(relayer).catch((erreur: unknown) => {
        requete.log.warn({ err: erreur }, 'signal d’appel non relayé');
      });
    });
  });

  /**
   * De quoi joindre l'autre quand la liaison directe est impossible.
   *
   * Vide si le relais manque ou ne répond pas : l'appel se tente quand même,
   * il aboutit souvent sans lui.
   */
  app.get(
    '/couples/:coupleId/appels/relais',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const moi = requete.identite!.partenaireId;
      if (!(await appels.partenaireOppose(coupleId, moi))) {
        return reponse.code(403).send({ motif: 'non_membre' });
      }
      if (!relais) return { serveurs: [] };
      try {
        return await relais.ouvrirUnAcces();
      } catch (erreur) {
        requete.log.warn({ err: erreur }, 'relais d’appel indisponible');
        return { serveurs: [] };
      }
    },
  );

  app.get(
    '/couples/:coupleId/appels/courant',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const resultat = await appels.courant(
        coupleId,
        requete.identite!.partenaireId,
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }
      return { appel: resultat.appel ?? null };
    },
  );

  app.post(
    '/couples/:coupleId/appels',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId } = requete.params as { coupleId: string };
      const corps = requete.body as { sorte?: SorteAppel };
      if (corps?.sorte !== 'audio' && corps?.sorte !== 'video') {
        return reponse.code(400).send({ motif: 'champs_manquants' });
      }

      const moi = requete.identite!.partenaireId;
      const resultat = await appels.proposer(coupleId, moi, corps.sorte);
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }

      // Par le canal **et** par une notification, sans choisir. Un téléphone en
      // veille garde un moment un canal « ouvert » que plus personne n'écoute :
      // s'y fier ferait sonner dans le vide. L'application, si elle est à
      // l'écran, tait la notification.
      armerLaFin();
      const destinataireId = await appels.partenaireOppose(coupleId, moi);
      if (destinataireId) {
        pousser(destinataireId, {
          sorte: 'sonne',
          appel: resultat.appel,
          coupleId,
        });
        // Sans attendre : l'appelant n'a pas à patienter le temps de Google.
        signalerAppel(destinataireId).catch((erreur: unknown) => {
          requete.log.warn({ err: erreur }, 'appel non signalé');
        });
      }

      return reponse.code(201).send({ appel: resultat.appel });
    },
  );

  app.post(
    '/couples/:coupleId/appels/:appelId/accepter',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, appelId } = requete.params as {
        coupleId: string;
        appelId: string;
      };
      const moi = requete.identite!.partenaireId;

      const resultat = await appels.accepter(coupleId, moi, appelId);
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }

      // L'appelant doit savoir qu'on a décroché : c'est ce qui déclenche
      // l'échange des descriptions de session de son côté.
      const destinataireId = await appels.partenaireOppose(coupleId, moi);
      if (destinataireId) {
        pousser(destinataireId, {
          sorte: 'decroche',
          appel: resultat.appel,
          coupleId,
        });
      }

      return { appel: resultat.appel };
    },
  );

  app.post(
    '/couples/:coupleId/appels/:appelId/fin',
    { preHandler: authentifier },
    async (requete, reponse) => {
      const { coupleId, appelId } = requete.params as {
        coupleId: string;
        appelId: string;
      };
      const corps = requete.body as { raison?: RaisonFin };
      const moi = requete.identite!.partenaireId;

      const resultat = await appels.terminer(
        coupleId,
        moi,
        appelId,
        corps?.raison ?? 'raccroche',
      );
      if (!resultat.ok) {
        return reponse
          .code(repondre(resultat.motif))
          .send({ motif: resultat.motif });
      }

      const destinataireId = await appels.partenaireOppose(coupleId, moi);
      if (destinataireId) {
        pousser(destinataireId, {
          sorte: 'fin',
          appel: resultat.appel,
          coupleId,
        });
      }

      return { appel: resultat.appel };
    },
  );
}
