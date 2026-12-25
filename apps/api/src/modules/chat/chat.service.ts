/**
 * Pôle ① — Chat du couple. **Le serveur achemine, il ne lit pas.**
 *
 * C'est la différence avec les tranches précédentes : ailleurs, le serveur
 * décidait de ce qui redescend. Ici il n'a rien à décider, parce qu'il n'a rien
 * compris. Une enveloppe `m1.<nonce>.<scellé>` entre, la même ressort.
 *
 * Ce qui rend la promesse crédible n'est pas une discipline d'appel mais
 * l'absence de surface : **aucun champ de texte en clair n'existe** — ni dans
 * le modèle, ni dans le schéma, ni dans les corps de requête acceptés. On ne
 * divulgue pas ce qu'on n'a pas de place pour stocker.
 *
 * Ce que le serveur voit malgré tout, et qu'il faut assumer : qui écrit à qui,
 * quand, à quel rythme, et la taille des messages. Les métadonnées ne sont pas
 * chiffrées, et aucune formulation ne doit laisser croire le contraire.
 */

import { randomUUID } from 'node:crypto';
import {
  dureeVocalValide,
  estScelle,
  estScelleMessage,
  type PartenaireId,
} from '@lonlonbenu/shared';
import type {
  CleDeSecours,
  CoupleServeur,
  Depot,
  EpingleServeur,
  MessageAllege,
  MessageScelle,
  PositionMessage,
} from '../../domaine/depot.ts';
import { prevenirLAutre, type Expediteur } from '../notifications/expedition.ts';

export type RefusChat =
  | 'couple_introuvable'
  | 'non_membre'
  | 'couple_dissocie'
  | 'enveloppe_invalide'
  | 'date_invalide'
  | 'curseur_invalide'
  | 'identifiant_invalide'
  | 'deja_remis'
  | 'introuvable'
  | 'cle_manquante'
  /** Une autre clé est en place : la remplacer se demande explicitement. */
  | 'cle_deja_publiee'
  | 'secours_invalide'
  /** L'autre a changé de clé entre-temps : l'accord ne vaut plus. */
  | 'cle_autre_changee'
  /** Durée de note vocale hors des bornes admises. */
  | 'duree_invalide'
  /** On ne retire que ses propres messages. */
  | 'pas_mon_message'
  /** Un message déjà retiré n'a plus rien à retirer. */
  | 'deja_retire';

export interface ClesDuCouple {
  /** Ma clé publique, si je l'ai publiée. */
  mienne?: string;
  /** Celle de l'autre, indispensable pour lui écrire. */
  autre?: string;
  /** Celles que l'autre a quittées : pour relire ce qui date d'avant. */
  autresAnciennes?: string[];
  /** Je suis reparti·e avec une clé neuve : une partie du passé m'est fermée. */
  mienneChangee?: true;
  /** Les clés d'avant que l'autre m'a rendues, scellées. */
  rendues?: string;
  /** J'ai déjà rendu les siennes à l'autre. */
  autreRendues?: true;
  /** Faux tant que l'un des deux n'a pas publié la sienne. */
  echangePret: boolean;
  /** Quand j'ai sauvegardé ma clé. L'autre n'a pas à savoir si je l'ai fait. */
  secoursLe?: string;
}

/** Tel qu'une page le sert. `envoyeLe` y vaut la date de remise s'il y en a une. */
export type MessageDePage = Omit<MessageAllege, 'remettreLe'>;

export interface DemandeDePage {
  limite: number;
  /** Curseur rendu par la page précédente : la suite, vers le passé. */
  avant?: string;
  /** `instant` de la lecture précédente : ce qui a changé depuis. */
  depuis?: string;
  /** Messages hors page dont le téléphone montre un extrait. */
  avec?: readonly string[];
}

export interface PageDeChat {
  /** Du plus ancien au plus récent. */
  messages: MessageDePage[];
  /** Curseur vers les messages plus anciens. Absent : il n'y en a plus. */
  suite?: string;
  /** Ce qui suit n'accompagne que la page la plus récente. */
  instant?: string;
  nonLus?: number;
  epingle?: EpingleServeur;
  annexes?: MessageDePage[];
  modifies?: MessageDePage[];
  /** Trop de changements pour les énumérer : oublier ce qui est plus ancien. */
  modifiesTronques?: boolean;
}

/** Une page. Au-delà, on retomberait dans ce que la pagination évite. */
export const LIMITE_PAGE_MAX = 200;
const LIMITE_ANNEXES = 50;
const LIMITE_MODIFIES = 500;

/**
 * Recul de `instant` : un changement daté juste avant la lecture mais écrit
 * juste après serait sinon manqué par celle-ci et par la suivante.
 */
const MARGE_INSTANT_MS = 10_000;

const versCurseur = (m: MessageDePage): string => `${m.envoyeLe}_${m.id}`;

function lireLeCurseur(curseur: string): PositionMessage | undefined {
  const coupure = curseur.indexOf('_');
  const date = curseur.slice(0, coupure);
  const id = curseur.slice(coupure + 1);
  if (coupure < 0 || !id || Number.isNaN(Date.parse(date))) return undefined;
  return { date: new Date(date).toISOString(), id };
}

/**
 * Un message programmé se lit à l'heure où il est arrivé. Laisser sa date
 * d'écriture le ferait passer pour ancien au milieu des messages du jour.
 */
const pourUnePage = ({ remettreLe, ...m }: MessageAllege): MessageDePage => ({
  ...m,
  envoyeLe: remettreLe ?? m.envoyeLe,
});

/** Une clé de 32 octets scellée tient en 150 caractères. */
const LONGUEUR_MAX_SECOURS = 400;

/** Une quarantaine de clés : bien plus que personne n'en usera. */
const LONGUEUR_MAX_CLES_RENDUES = 4000;

const IDENTIFIANT_CLIENT = /^[\w-]{8,64}$/;

export interface ServiceChat {
  publierClePublique(
    coupleId: string,
    partenaireId: PartenaireId,
    clePublique: string,
    remplacer?: boolean,
  ): Promise<{ ok: boolean; motif?: RefusChat; cles?: ClesDuCouple }>;
  /**
   * Rend à l'autre les clés d'avant. `cleDeLAutre` est celle que la personne a
   * vérifiée : si elle a changé depuis, rien n'est rendu.
   */
  rendreLesCles(
    coupleId: string,
    partenaireId: PartenaireId,
    cleDeLAutre: string,
    enveloppe: string,
  ): Promise<{ ok: boolean; motif?: RefusChat; cles?: ClesDuCouple }>;
  /** Sa propre clé scellée, pour l'ouvrir sur un nouveau téléphone. */
  lireSecours(
    coupleId: string,
    partenaireId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusChat; secours?: CleDeSecours }>;
  /** Sans enveloppe : l'oublie. */
  definirSecours(
    coupleId: string,
    partenaireId: PartenaireId,
    clePublique: string,
    enveloppe?: string,
  ): Promise<{ ok: boolean; motif?: RefusChat; cles?: ClesDuCouple }>;
  cles(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusChat; cles?: ClesDuCouple }>;
  lister(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusChat; messages?: MessageScelle[] }>;
  /** Les derniers messages, ou ceux d'avant. `lister` reste entier. */
  page(
    coupleId: string,
    lecteurId: PartenaireId,
    demande: DemandeDePage,
  ): Promise<{ ok: boolean; motif?: RefusChat; page?: PageDeChat }>;
  parIds(
    coupleId: string,
    lecteurId: PartenaireId,
    ids: readonly string[],
  ): Promise<{ ok: boolean; motif?: RefusChat; messages?: MessageDePage[] }>;
  audio(
    coupleId: string,
    lecteurId: PartenaireId,
    messageId: string,
  ): Promise<{ ok: boolean; motif?: RefusChat; audioScelle?: string }>;
  envoyer(
    coupleId: string,
    auteurId: PartenaireId,
    enveloppe: string,
    /**
     * Message programmé (§8.3) : instant de remise, ISO 8601. Absent = tout
     * de suite.
     */
    remettreLe?: string,
    /** Note vocale accompagnant le message (§8.3). */
    vocal?: { audioScelle: string; dureeS: number },
    /** Tiré par le téléphone : le même envoi repris ne crée rien. */
    idClient?: string,
  ): Promise<{
    ok: boolean;
    motif?: RefusChat;
    message?: MessageScelle;
    /** Déjà reçu : l'autre a été prévenu la première fois. */
    dejaRecu?: boolean;
  }>;
  /** Messages que j'ai programmés et qui n'ont pas encore été remis. */
  enAttente(
    coupleId: string,
    auteurId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusChat; messages?: MessageScelle[] }>;
  /** Annule un envoi programmé. Seul son auteur le peut. */
  annuler(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusChat }>;
  marquerLus(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusChat }>;
  /** Retire un message pour les deux. Seul son auteur le peut. */
  retirer(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusChat; message?: MessageScelle }>;
  /** Pose, remplace ou retire sa réaction. `undefined` retire. */
  reagir(
    coupleId: string,
    partenaireId: PartenaireId,
    messageId: string,
    emojiScelle?: string,
  ): Promise<{ ok: boolean; motif?: RefusChat; message?: MessageScelle }>;
  epingle(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusChat; epingle?: EpingleServeur }>;
  /** Épingle un message, ou décroche l'épingle si `messageId` est absent. */
  epingler(
    coupleId: string,
    partenaireId: PartenaireId,
    messageId?: string,
  ): Promise<{ ok: boolean; motif?: RefusChat; epingle?: EpingleServeur }>;
}

async function autoriser(
  depot: Depot,
  coupleId: string,
  lecteurId: PartenaireId,
): Promise<{ couple: CoupleServeur } | { motif: RefusChat }> {
  const enregistrement = await depot.couples.parId(coupleId);
  if (!enregistrement) return { motif: 'couple_introuvable' };
  if (enregistrement.dissocieLe) return { motif: 'couple_dissocie' };
  if (!enregistrement.couple.partenaires.some((p) => p.id === lecteurId)) {
    return { motif: 'non_membre' };
  }
  return { couple: enregistrement };
}

export function creerServiceChat(
  depot: Depot,
  expediteur?: Expediteur,
  /** Prévenu de l'heure d'un message programmé, pour l'annoncer à temps. */
  surProgramme: (quand: Date) => void = () => undefined,
): ServiceChat {
  async function clesDuCouple(
    couple: CoupleServeur,
    lecteurId: PartenaireId,
  ): Promise<ClesDuCouple> {
    const autreId = couple.couple.partenaires.find((p) => p.id !== lecteurId)?.id;
    const [
      mienne,
      autre,
      autresAnciennes,
      miennesAnciennes,
      rendues,
      autreRendues,
      secours,
    ] = await Promise.all([
      depot.chat.clePublique(lecteurId),
      autreId ? depot.chat.clePublique(autreId) : Promise.resolve(undefined),
      autreId ? depot.chat.anciennesCles(autreId) : Promise.resolve([]),
      depot.chat.anciennesCles(lecteurId),
      depot.chat.clesRendues(lecteurId),
      autreId ? depot.chat.clesRendues(autreId) : Promise.resolve(undefined),
      depot.chat.secours(lecteurId),
    ]);
    return {
      mienne,
      autre,
      ...(autresAnciennes.length > 0 ? { autresAnciennes } : {}),
      ...(miennesAnciennes.length > 0 ? { mienneChangee: true as const } : {}),
      ...(rendues ? { rendues } : {}),
      ...(autreRendues ? { autreRendues: true as const } : {}),
      echangePret: !!mienne && !!autre,
      ...(secours ? { secoursLe: secours.creeLe } : {}),
    };
  }

  return {
    async publierClePublique(coupleId, partenaireId, clePublique, remplacer) {
      const acces = await autoriser(depot, coupleId, partenaireId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      if (!clePublique.trim()) return { ok: false, motif: 'cle_manquante' };

      // Le serveur ne stocke que des clés publiques. Il n'existe aucun endpoint
      // qui accepterait une clé privée en clair, et il ne doit jamais en exister.
      const cle = clePublique.trim();
      const enVigueur = await depot.chat.definirClePublique(
        partenaireId,
        cle,
        remplacer,
      );
      // Un second téléphone remplaçait la clé du premier sans rien dire, et
      // toute la conversation devenait illisible.
      if (enVigueur !== cle) return { ok: false, motif: 'cle_deja_publiee' };
      return { ok: true, cles: await clesDuCouple(acces.couple, partenaireId) };
    },

    async rendreLesCles(coupleId, partenaireId, cleDeLAutre, enveloppe) {
      const acces = await autoriser(depot, coupleId, partenaireId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (
        !estScelleMessage(enveloppe) ||
        enveloppe.length > LONGUEUR_MAX_CLES_RENDUES
      ) {
        return { ok: false, motif: 'enveloppe_invalide' };
      }
      const autre = acces.couple.couple.partenaires.find(
        (p) => p.id !== partenaireId,
      );
      if (
        !autre ||
        !(await depot.chat.definirClesRendues(autre.id, cleDeLAutre, enveloppe))
      ) {
        return { ok: false, motif: 'cle_autre_changee' };
      }
      return { ok: true, cles: await clesDuCouple(acces.couple, partenaireId) };
    },

    async lireSecours(coupleId, partenaireId) {
      const acces = await autoriser(depot, coupleId, partenaireId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      const secours = await depot.chat.secours(partenaireId);
      return secours ? { ok: true, secours } : { ok: false, motif: 'introuvable' };
    },

    async definirSecours(coupleId, partenaireId, clePublique, enveloppe) {
      const acces = await autoriser(depot, coupleId, partenaireId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (
        enveloppe !== undefined &&
        (!estScelle(enveloppe) || enveloppe.length > LONGUEUR_MAX_SECOURS)
      ) {
        return { ok: false, motif: 'secours_invalide' };
      }
      const fait = await depot.chat.definirSecours(
        partenaireId,
        clePublique,
        enveloppe ? { enveloppe, creeLe: new Date().toISOString() } : undefined,
      );
      if (!fait) return { ok: false, motif: 'cle_deja_publiee' };
      return { ok: true, cles: await clesDuCouple(acces.couple, partenaireId) };
    },

    async cles(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      return { ok: true, cles: await clesDuCouple(acces.couple, lecteurId) };
    },

    async lister(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      // Les deux membres ont droit aux mêmes enveloppes, et le serveur serait
      // de toute façon incapable de trier sur un contenu qu'il ne peut pas
      // lire. Le seul filtre porte sur le temps : un message programmé
      // n'apparaît dans la conversation qu'à l'heure dite — et pas même chez
      // son auteur, sinon la capsule n'aurait plus de sens pour lui.
      const maintenant = Date.now();
      const messages = (await depot.chat.messages(coupleId)).filter(
        (m) => !m.remettreLe || Date.parse(m.remettreLe) <= maintenant,
      );

      return { ok: true, messages };
    },

    async page(coupleId, lecteurId, { limite, avant, depuis, avec = [] }) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const position = avant === undefined ? undefined : lireLeCurseur(avant);
      if (avant !== undefined && !position) {
        return { ok: false, motif: 'curseur_invalide' };
      }
      if (depuis !== undefined && Number.isNaN(Date.parse(depuis))) {
        return { ok: false, motif: 'date_invalide' };
      }

      const debut = new Date();
      const maintenant = debut.toISOString();
      const taille = Math.min(
        Math.max(Math.trunc(limite) || 1, 1),
        LIMITE_PAGE_MAX,
      );

      // Un de plus que demandé : c'est lui qui dit s'il y a une suite.
      const lus = (
        await depot.chat.page(coupleId, {
          limite: taille + 1,
          maintenant,
          ...(position ? { avant: position } : {}),
        })
      ).map(pourUnePage);
      const messages = lus.slice(-taille);
      const suite = lus.length > taille ? versCurseur(messages[0]!) : undefined;
      if (position)
        return { ok: true, page: { messages, ...(suite ? { suite } : {}) } };

      const [nonLus, epingle, modifies] = await Promise.all([
        depot.chat.nombreNonLus(coupleId, lecteurId, maintenant),
        depot.chat.epingle(coupleId),
        depuis === undefined
          ? []
          : depot.chat.modifiesDepuis(
              coupleId,
              new Date(depuis).toISOString(),
              LIMITE_MODIFIES + 1,
              maintenant,
            ),
      ]);

      const presents = new Set(messages.map((m) => m.id));
      const manquants = [
        ...new Set([...(epingle ? [epingle.messageId] : []), ...avec]),
      ]
        .filter((id) => !presents.has(id))
        .slice(0, LIMITE_ANNEXES);
      const annexes =
        manquants.length > 0
          ? await depot.chat.parIds(coupleId, manquants, maintenant)
          : [];

      return {
        ok: true,
        page: {
          messages,
          ...(suite ? { suite } : {}),
          instant: new Date(debut.getTime() - MARGE_INSTANT_MS).toISOString(),
          nonLus,
          ...(epingle ? { epingle } : {}),
          annexes: annexes.map(pourUnePage),
          modifies: modifies.slice(0, LIMITE_MODIFIES).map(pourUnePage),
          modifiesTronques: modifies.length > LIMITE_MODIFIES,
        },
      };
    },

    async parIds(coupleId, lecteurId, ids) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      const messages = await depot.chat.parIds(
        coupleId,
        ids.slice(0, LIMITE_ANNEXES),
        new Date().toISOString(),
      );
      return { ok: true, messages: messages.map(pourUnePage) };
    },

    async audio(coupleId, lecteurId, messageId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      const audioScelle = await depot.chat.audio(
        coupleId,
        messageId,
        new Date().toISOString(),
      );
      return audioScelle
        ? { ok: true, audioScelle }
        : { ok: false, motif: 'introuvable' };
    },

    async enAttente(coupleId, auteurId) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const maintenant = Date.now();
      // Les siens seulement : voir ceux de l'autre reviendrait à connaître
      // à l'avance une surprise qu'il prépare.
      return {
        ok: true,
        messages: (await depot.chat.messages(coupleId)).filter(
          (m) =>
            m.auteurId === auteurId &&
            m.remettreLe !== undefined &&
            Date.parse(m.remettreLe) > maintenant,
        ),
      };
    },

    async annuler(coupleId, auteurId, id) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const message = (await depot.chat.messages(coupleId)).find(
        (m) => m.id === id,
      );
      if (!message || message.auteurId !== auteurId) {
        return { ok: false, motif: 'introuvable' };
      }

      // Un message déjà remis ne s'annule pas : il a été lu, peut-être
      // répondu. Le retirer réécrirait une conversation à deux.
      if (!message.remettreLe || Date.parse(message.remettreLe) <= Date.now()) {
        return { ok: false, motif: 'deja_remis' };
      }

      await depot.chat.supprimer(coupleId, id);
      return { ok: true };
    },

    async envoyer(coupleId, auteurId, enveloppe, remettreLe, vocal, idClient) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      // Refus de tout ce qui n'a pas la forme d'une enveloppe scellée : c'est
      // la seule vérification possible, et elle empêche un client bogué de
      // déposer du clair par inadvertance.
      if (!estScelleMessage(enveloppe)) {
        return { ok: false, motif: 'enveloppe_invalide' };
      }

      if (vocal) {
        if (!estScelleMessage(vocal.audioScelle)) {
          return { ok: false, motif: 'enveloppe_invalide' };
        }
        // Le plafond de durée n'est pas un confort d'interface : c'est lui qui
        // garde le poids en base prévisible, et il ne tient que si le serveur
        // le fait respecter. Un client modifié pourrait sinon y déposer un
        // fichier de plusieurs méga-octets.
        if (!dureeVocalValide(vocal.dureeS)) {
          return { ok: false, motif: 'duree_invalide' };
        }
      }

      // Une date de remise illisible ferait un message jamais délivré : il
      // disparaîtrait de la conversation sans que personne ne sache pourquoi.
      if (remettreLe !== undefined && Number.isNaN(Date.parse(remettreLe))) {
        return { ok: false, motif: 'date_invalide' };
      }

      if (idClient !== undefined && !IDENTIFIANT_CLIENT.test(idClient)) {
        return { ok: false, motif: 'identifiant_invalide' };
      }

      const message: MessageScelle = {
        id: randomUUID(),
        auteurId,
        enveloppe,
        // Une date déjà passée n'est pas une erreur : c'est un envoi
        // immédiat, et refuser ferait échouer une programmation à la minute
        // près pour rien.
        remettreLe:
          remettreLe && Date.parse(remettreLe) > Date.now()
            ? new Date(remettreLe).toISOString()
            : undefined,
        envoyeLe: new Date().toISOString(),
        ...(vocal
          ? {
              vocal: {
                audioScelle: vocal.audioScelle,
                dureeS: Math.round(vocal.dureeS),
              },
            }
          : {}),
      };
      if (!(await depot.chat.ajouter(coupleId, message, idClient))) {
        const recu = await depot.chat.parIdClient(coupleId, auteurId, idClient!);
        return recu
          ? { ok: true, message: recu, dejaRecu: true }
          : { ok: false, motif: 'introuvable' };
      }
      // Un message programmé n'existe pas encore pour l'autre.
      if (message.remettreLe) {
        surProgramme(new Date(message.remettreLe));
      } else {
        await prevenirLAutre(expediteur, acces.couple, auteurId, 'message');
      }
      return { ok: true, message };
    },

    async marquerLus(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const maintenant = new Date().toISOString();
      await depot.chat.marquerLus(coupleId, lecteurId, maintenant);

      // Ce qui attendait la fin du « ne pas déranger » n'a plus lieu d'être :
      // annoncer au réveil un message déjà lu la veille serait un faux signal.
      const perimees = (await depot.notifications.enAttente(lecteurId)).filter(
        (n) => n.categorie === 'message',
      );
      if (perimees.length > 0) {
        await depot.notifications.marquerExpediees(
          perimees.map((n) => n.id),
          maintenant,
        );
      }
      return { ok: true };
    },

    /**
     * Retire un message pour les deux.
     *
     * **Seul son auteur le peut.** Retirer le message de l'autre reviendrait à
     * effacer sa parole, ce qu'aucune messagerie ne permet et qu'un couple ne
     * devrait pas pouvoir faire.
     *
     * L'enveloppe est vidée du serveur : le texte disparaît vraiment. La ligne
     * reste, et les deux voient qu'un message a été retiré — sans quoi l'autre
     * verrait un trou dans la conversation et douterait de ce qu'il a lu.
     */
    async retirer(coupleId, auteurId, id) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const message = await depot.chat.messageParId(coupleId, id);
      if (!message) return { ok: false, motif: 'introuvable' };
      if (message.auteurId !== auteurId) {
        return { ok: false, motif: 'pas_mon_message' };
      }
      if (message.retireLe) return { ok: false, motif: 'deja_retire' };

      await depot.chat.retirer(coupleId, id, new Date().toISOString());

      // Un message épinglé qui vient d'être retiré ne doit pas rester en
      // bandeau : l'épingle pointerait sur un vide.
      const epingle = await depot.chat.epingle(coupleId);
      if (epingle?.messageId === id) await depot.chat.desepingler(coupleId);

      return {
        ok: true,
        message: (await depot.chat.messageParId(coupleId, id))!,
      };
    },

    /**
     * Réagit à un message, ou retire sa réaction.
     *
     * On réagit à ses propres messages comme à ceux de l'autre : c'est ainsi
     * partout, et l'interdire n'aurait protégé de rien.
     */
    async reagir(coupleId, partenaireId, messageId, emojiScelle) {
      const acces = await autoriser(depot, coupleId, partenaireId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const message = await depot.chat.messageParId(coupleId, messageId);
      if (!message) return { ok: false, motif: 'introuvable' };
      // Un message retiré n'a plus de contenu : il n'y a plus à quoi réagir.
      if (message.retireLe) return { ok: false, motif: 'deja_retire' };

      if (emojiScelle === undefined) {
        await depot.chat.retirerReaction(
          coupleId,
          messageId,
          partenaireId,
          new Date().toISOString(),
        );
      } else {
        if (!estScelleMessage(emojiScelle)) {
          return { ok: false, motif: 'enveloppe_invalide' };
        }
        await depot.chat.reagir(coupleId, messageId, {
          partenaireId,
          emojiScelle,
          majLe: new Date().toISOString(),
        });
      }

      return {
        ok: true,
        message: (await depot.chat.messageParId(coupleId, messageId))!,
      };
    },

    async epingle(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const epingle = await depot.chat.epingle(coupleId);
      return { ok: true, ...(epingle ? { epingle } : {}) };
    },

    /**
     * Épingle un message, ou décroche l'épingle.
     *
     * Les deux peuvent épingler et décrocher : l'épingle appartient à la
     * conversation, pas à celui qui l'a posée. Une épingle que seul son auteur
     * pourrait retirer serait une décision imposée à l'autre.
     */
    async epingler(coupleId, partenaireId, messageId) {
      const acces = await autoriser(depot, coupleId, partenaireId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      if (messageId === undefined) {
        await depot.chat.desepingler(coupleId);
        return { ok: true };
      }

      const message = await depot.chat.messageParId(coupleId, messageId);
      if (!message) return { ok: false, motif: 'introuvable' };
      if (message.retireLe) return { ok: false, motif: 'deja_retire' };

      const epingle: EpingleServeur = {
        messageId,
        epinglePar: partenaireId,
        epingleLe: new Date().toISOString(),
      };
      await depot.chat.epingler(coupleId, epingle);
      return { ok: true, epingle };
    },
  };
}
