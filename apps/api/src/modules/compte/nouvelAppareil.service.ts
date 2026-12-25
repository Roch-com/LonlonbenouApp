/**
 * Pôle ⑥ — prévenir quand un compte s'ouvre sur un téléphone inconnu.
 *
 * **L'alerte ne va qu'au titulaire du compte.** Le partenaire n'en sait rien :
 * lui dire que l'autre a changé de téléphone serait une observation. Elle ne
 * dit que l'appareil et l'heure, jamais un lieu ni une adresse réseau.
 *
 * Elle ne suit ni le silence nocturne ni les réglages : pouvoir la faire taire
 * servirait surtout à celui qui vient d'entrer.
 */
import { createHash } from 'node:crypto';
import type { PartenaireId } from '@lonlonbenu/shared';
import type { Depot } from '../../domaine/depot.ts';
import type { DepotOAuth } from '../../securite/oauth/depotOAuth.ts';
import type { Courrier } from '../courrier/courrier.ts';
import type { Expediteur } from '../notifications/expedition.ts';

export interface Connexion {
  compteId: PartenaireId;
  session: string;
  /** Identifiant que le téléphone s'est donné. Absent des anciennes versions. */
  appareilId?: string | undefined;
  /** Son nom lisible, déjà nettoyé. */
  appareil?: string | undefined;
}

export interface ServiceNouvelAppareil {
  /** Après un mot de passe accepté. Ne lève jamais : la connexion a eu lieu. */
  connexion(connexion: Connexion): Promise<void>;
  /** Après un renouvellement : ce téléphone était déjà là, on le retient. */
  renouvellement(connexion: Connexion): Promise<void>;
}

export function nettoyerIdAppareil(brut: unknown): string | undefined {
  return typeof brut === 'string' && /^[\w-]{16,100}$/.test(brut)
    ? brut
    : undefined;
}

const empreinteDe = (id: string) =>
  createHash('sha256').update(id).digest('base64url');

function heureLisible(quand: Date, fuseau?: string): string {
  const texte = quand.toLocaleString('fr-FR', {
    timeZone: fuseau ?? 'UTC',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  return fuseau ? texte : `${texte} (heure universelle)`;
}

export function creerServiceNouvelAppareil(
  depot: Depot,
  depotOAuth: DepotOAuth,
  expediteur: Expediteur,
  courrier: Courrier,
  journal: { warn(objet: unknown, message: string): void } = console,
): ServiceNouvelAppareil {
  const { appareilsConnus, rafraichissements, comptes } = depotOAuth;

  async function retenir({ compteId, session, appareilId }: Connexion) {
    if (!appareilId) return;
    await appareilsConnus.retenir(compteId, empreinteDe(appareilId), session);
  }

  async function alerter({ compteId, session, appareil }: Connexion) {
    const compte = await comptes.parId(compteId);
    if (!compte) return;
    const { fuseau } = await depot.notifications.preferences(compteId);
    const envois = await Promise.allSettled([
      expediteur.signalerConnexion(compteId, session),
      courrier.envoyer({
        destinataire: compte.courriel,
        sujet: 'Nouvelle connexion à votre compte LONLONBENU',
        corps: [
          'Votre compte LONLONBENU vient d’être ouvert sur un nouvel appareil.',
          '',
          `Appareil : ${appareil ?? 'sans nom'}`,
          `Date : ${heureLisible(new Date(), fuseau)}`,
          '',
          'Si c’est vous, il n’y a rien à faire.',
          '',
          'Sinon, changez votre mot de passe dans LONLONBENU : les autres',
          'appareils seront déconnectés. Si vous n’arrivez plus à entrer,',
          'choisissez « Mot de passe oublié ».',
        ].join('\n'),
      }),
    ]);
    for (const envoi of envois) {
      if (envoi.status === 'rejected') avertir(envoi.reason);
    }
  }

  const avertir = (erreur: unknown) =>
    journal.warn(
      { raison: (erreur as Error).message },
      'alerte de nouvel appareil incomplète',
    );

  return {
    async connexion(connexion) {
      const { compteId, session, appareilId } = connexion;
      try {
        const connu =
          !!appareilId &&
          (await appareilsConnus.connait(compteId, empreinteDe(appareilId)));
        // Le tout premier téléphone d'un compte n'a personne à prévenir.
        const aPrevenir =
          !connu && (await rafraichissements.dejaServi(compteId, session));
        await retenir(connexion);
        // Sans attendre : un courriel lent ne doit pas retarder l'entrée.
        if (aPrevenir) void alerter(connexion).catch(avertir);
      } catch (erreur) {
        avertir(erreur);
      }
    },

    async renouvellement(connexion) {
      try {
        await retenir(connexion);
      } catch (erreur) {
        avertir(erreur);
      }
    },
  };
}
