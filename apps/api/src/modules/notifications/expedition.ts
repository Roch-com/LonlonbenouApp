/**
 * Exigence 4 — expédition des notifications, branchée sur `deciderRemise`.
 *
 * Point de passage unique du serveur. Aucun module ne pousse directement : tout
 * appelle `publier`, qui interroge la logique déjà écrite et testée côté
 * partagé. Le serveur n'a donc pas sa propre politique de notification — il
 * exécute la même.
 *
 * Le regroupement, lui, est bien un travail de serveur : le mobile décidait du
 * sort d'une notification mais n'avait aucun moyen de remettre plus tard ce
 * qu'il avait mis de côté. C'est `viderLaFile` qui s'en charge.
 */

import {
  deciderRemise,
  definitionCategorie,
  estEnSilence,
  finDuSilence,
  heureDeRemise,
  phrasePoussee,
  type CategorieNotification,
  type PartenaireId,
  type RubriquePush,
} from '@lonlonbenu/shared';
import type {
  CoupleServeur,
  Depot,
  NotificationServeur,
} from '../../domaine/depot.ts';
import { ErreurPush, type Transport } from './transport.ts';

export interface ANotifier {
  destinataireId: PartenaireId;
  categorie: CategorieNotification;
  texte: string;
}

/** Un envoi refusé par Google se retente à ce rythme, sans insister. */
const NOUVEL_ESSAI_MS = 60 * 60_000;

export interface Expediteur {
  publier(
    entrees: readonly ANotifier[],
    maintenant?: Date,
  ): Promise<NotificationServeur[]>;
  viderLaFile(partenaireId: PartenaireId, maintenant?: Date): Promise<number>;
  /** Quand repasser pour cette personne, ou rien si sa file est vide. */
  prochaineRemise(
    partenaireId: PartenaireId,
    maintenant?: Date,
  ): Promise<Date | undefined>;
  /**
   * Fait sonner un appel sur un téléphone où l'application est fermée.
   *
   * Rien n'est mis en file : un appel annoncé au réveil n'est plus un appel.
   * Celui qu'on n'a pas pu signaler laisse sa trace dans la conversation.
   */
  signalerAppel(partenaireId: PartenaireId, maintenant?: Date): Promise<void>;
  /**
   * Prévient les autres téléphones d'un compte qu'il vient de s'ouvrir
   * ailleurs. Hors réglages et hors silence : c'est une alerte de sécurité.
   */
  signalerConnexion(partenaireId: PartenaireId, nouvelle: string): Promise<void>;
}

let compteur = 0;
function identifiant(): string {
  compteur += 1;
  return `${Date.now().toString(36)}-${compteur.toString(36)}`;
}

export function creerExpediteur(
  depot: Depot,
  transport: Transport,
  journal: { warn(objet: unknown, message: string): void } = console,
  /** Appelé quand quelque chose devra partir plus tard. */
  surEcheance: (quand: Date) => void = () => undefined,
): Expediteur {
  /**
   * Rend `false` seulement si le partenaire a des appareils inscrits et
   * qu'aucun n'a reçu le message. Un partenaire sans appareil n'est pas un
   * échec : il n'a simplement rien à recevoir en push, la notification reste
   * au journal comme les autres.
   */
  async function pousser(
    partenaireId: PartenaireId,
    categorie: RubriquePush,
    nombre: number,
    saufSession?: string,
  ): Promise<boolean> {
    const appareils = (await depot.appareils.parPartenaire(partenaireId)).filter(
      (a) => !saufSession || a.session !== saufSession,
    );
    if (appareils.length === 0) return true;

    let unAuMoins = false;

    for (const appareil of appareils) {
      try {
        await transport.pousser({
          appareil,
          titre: categorie === 'sos' ? 'SOS' : 'LONLONBENU',
          corps: phrasePoussee(categorie, nombre),
          categorie,
          regroupees: nombre,
        });
        unAuMoins = true;
      } catch (erreur) {
        // Un appareil qui refuse ne doit pas empêcher l'autre de recevoir :
        // ils appartiennent à la même personne, pas au même destin.
        if (erreur instanceof ErreurPush && erreur.jetonInvalide) {
          // App désinstallée ou jeton révoqué : on délie, sans quoi on
          // pousserait éternellement dans le vide.
          await depot.appareils.supprimerParJeton(appareil.jetonPush);
        }
        journal.warn(
          {
            plateforme: appareil.plateforme,
            statut: erreur instanceof ErreurPush ? erreur.statut : undefined,
            // Jamais le jeton ni le contenu : ces journaux se relisent à
            // plusieurs et se recopient dans des tickets.
            raison: (erreur as Error).message,
          },
          'échec d’envoi push',
        );
      }
    }

    return unAuMoins;
  }

  /**
   * Délie les appareils d'un partenaire dont le couple est dissocié, **une fois
   * que plus rien ne l'attend**. Supprimer les jetons push au moment de la
   * dissociation détruirait le canal avant que l'annonce différée ait pu
   * partir : la personne découvrirait la séparation en trouvant l'app muette.
   */
  async function nettoyerAppareilsSiTermine(
    partenaireId: PartenaireId,
  ): Promise<void> {
    const couple = await depot.couples.parPartenaire(partenaireId);
    if (!couple?.dissocieLe) return;

    const reste = await depot.notifications.enAttente(partenaireId);
    if (reste.length === 0) {
      await depot.appareils.effacerPourPartenaire(partenaireId);
    }
  }

  return {
    async publier(entrees, maintenant = new Date()) {
      const enregistrees: NotificationServeur[] = [];

      for (const entree of entrees) {
        const preferences = await depot.notifications.preferences(
          entree.destinataireId,
        );
        const decision = deciderRemise(entree.categorie, preferences, maintenant);

        const notification: NotificationServeur = {
          id: identifiant(),
          destinataireId: entree.destinataireId,
          categorie: entree.categorie,
          texte: entree.texte,
          emiseLe: maintenant.toISOString(),
          remise: decision.remise,
          raison: decision.raison,
        };

        // Même « ignoree », l'entrée reste au journal : la personne doit pouvoir
        // retrouver ce qui ne lui a pas été signalé.
        if (decision.remise === 'envoyee') {
          // Pas d'horodatage d'expédition si rien n'est parti : la notification
          // reste en attente et sera reprise par `viderLaFile`. Marquer
          // « expédiée » un message que personne n'a reçu ferait mentir le
          // journal et perdrait définitivement l'information.
          if (await pousser(entree.destinataireId, entree.categorie, 1)) {
            notification.expedieeLe = maintenant.toISOString();
          }
        }

        await depot.notifications.ajouter(notification);
        enregistrees.push(notification);
        if (!notification.expedieeLe && notification.remise !== 'ignoree') {
          surEcheance(
            decision.remise === 'envoyee'
              ? new Date(maintenant.getTime() + NOUVEL_ESSAI_MS)
              : heureDeRemise(notification, preferences),
          );
        }
        await nettoyerAppareilsSiTermine(entree.destinataireId);
      }

      return enregistrees;
    },

    /**
     * Remet ce qui avait été mis de côté, en **un seul message** plutôt qu'en
     * rafale. Rend le nombre de notifications effectivement expédiées.
     */
    async viderLaFile(partenaireId, maintenant = new Date()) {
      const preferences = await depot.notifications.preferences(partenaireId);

      // Tant que le silence dure, on ne réveille personne.
      if (estEnSilence(preferences, maintenant)) return 0;

      const enAttente = await depot.notifications.enAttente(partenaireId);
      if (enAttente.length === 0) return 0;

      const aExpedier = enAttente.filter(
        (notification) => heureDeRemise(notification, preferences) <= maintenant,
      );

      if (aExpedier.length === 0) return 0;

      // Même règle qu'à la publication : on ne solde pas la file si rien
      // n'est parti, sinon la vague entière disparaît sur une panne réseau.
      // Tout du même genre ? On le dit, et toucher ouvre le bon écran.
      const genres = new Set(aExpedier.map((n) => n.categorie));
      const categorie = genres.size === 1 ? aExpedier[0]!.categorie : 'rappel';
      if (!(await pousser(partenaireId, categorie, aExpedier.length))) return 0;

      await depot.notifications.marquerExpediees(
        aExpedier.map((n) => n.id),
        maintenant.toISOString(),
      );
      await nettoyerAppareilsSiTermine(partenaireId);

      return aExpedier.length;
    },

    async prochaineRemise(partenaireId, maintenant = new Date()) {
      const enAttente = await depot.notifications.enAttente(partenaireId);
      if (enAttente.length === 0) return undefined;

      const preferences = await depot.notifications.preferences(partenaireId);
      const levee = finDuSilence(preferences, maintenant).getTime();
      const heures = enAttente.map((n) => {
        const prevue = Math.max(heureDeRemise(n, preferences).getTime(), levee);
        // Déjà due et toujours là : l'envoi a échoué, on laisse passer du temps.
        return prevue <= maintenant.getTime()
          ? maintenant.getTime() + NOUVEL_ESSAI_MS
          : prevue;
      });
      return new Date(Math.min(...heures));
    },

    async signalerAppel(partenaireId, maintenant = new Date()) {
      const preferences = await depot.notifications.preferences(partenaireId);
      if (
        preferences.parCategorie.message === 'jamais' ||
        estEnSilence(preferences, maintenant)
      ) {
        return;
      }
      await pousser(partenaireId, 'appel', 1);
    },

    async signalerConnexion(partenaireId, nouvelle) {
      await pousser(partenaireId, 'connexion', 1, nouvelle);
    },
  };
}

/**
 * Prévient l'autre membre du couple — **jamais l'auteur du geste**.
 *
 * Le destinataire est résolu ici, une fois pour toutes : aucun module n'a à
 * choisir à qui il s'adresse, donc aucun ne peut notifier quelqu'un de ce
 * qu'il vient d'envoyer lui-même.
 *
 * N'échoue pas : le geste, lui, est déjà enregistré. Répondre une erreur parce
 * que Firebase tousse ferait renvoyer le message une seconde fois.
 */
export async function prevenirLAutre(
  expediteur: Expediteur | undefined,
  couple: CoupleServeur,
  auteurId: PartenaireId,
  categorie: CategorieNotification,
): Promise<void> {
  const autre = couple.couple.partenaires.find((p) => p.id !== auteurId);
  if (!expediteur || !autre) return;
  try {
    await expediteur.publier([
      {
        destinataireId: autre.id,
        categorie,
        texte: definitionCategorie(categorie).libelle,
      },
    ]);
  } catch (erreur) {
    console.warn('[notifications] annonce perdue', (erreur as Error).message);
  }
}
