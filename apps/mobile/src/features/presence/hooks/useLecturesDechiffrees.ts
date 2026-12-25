/**
 * Ouverture des enveloppes, pour l'affichage seulement.
 *
 * Le clair n'existe que dans le retour de ces hooks, en mémoire, le temps du
 * rendu. Ni le cache local, ni le serveur n'en détiennent de copie.
 */
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { ouvrirMessage, type TypeMessage } from '@lonlonbenu/shared';
import { creerOuvreur, oublierLesClesDeLigne } from '@/lib/conversation';
import type { EtatEnvoi } from '@/lib/envois';
import type { MessageScelle } from '../api/chat.api';
import { cleDeMessages } from '../services/clesMessages';
import { useChat } from '../stores/chatStore';
import { usePresence } from '../stores/presenceStore';

/**
 * La clé du couple, **commune à tous les écrans**.
 *
 * Chaque composant la dérivait pour lui-même : à l'ouverture de la
 * conversation, un premier rendu sans clé vidait le cache que l'accueil venait
 * de remplir, puis une copie de la même clé — un autre objet — le vidait
 * encore. Tout l'historique était rouvert deux fois avant de s'afficher.
 */
interface EtatCle {
  autre?: string;
  cle?: Uint8Array;
  /** La clé n'a pas pu être dérivée : les messages se diront illisibles. */
  echec: boolean;
}

const useCle = create<EtatCle>(() => ({ echec: false }));

function suivreLaCle(autre: string | undefined): void {
  if (autre === useCle.getState().autre) return;

  // Autre partenaire, déconnexion ou séparation : le clair déjà ouvert part
  // avec la clé.
  ouvreur.vider();
  ouvreurAnnexes.vider();
  if (!autre) oublierLesClesDeLigne();
  useCle.setState({ autre, cle: undefined, echec: false });
  if (!autre) return;

  const encoreVoulue = () => useCle.getState().autre === autre;
  void cleDeMessages(autre).then(
    (cle) => encoreVoulue() && useCle.setState({ cle }),
    () => encoreVoulue() && useCle.setState({ echec: true }),
  );
}

/** Ouvre un texte scellé, ou rend `undefined` : jamais de chiffré à l'écran. */
function ouvrir(cle: Uint8Array | undefined, scelle?: string): string | undefined {
  if (!cle || !scelle) return undefined;
  try {
    return ouvrirMessage(cle, scelle);
  } catch {
    return undefined;
  }
}

export interface ReactionLisible {
  partenaireId: string;
  emoji: string;
}

export interface MessageLisible {
  id: string;
  auteurId: string;
  type: TypeMessage;
  texte: string;
  envoyeLe: string;
  luLe?: string;
  /** Message auquel celui-ci répond. Vient du chiffré, jamais du serveur. */
  repondA?: string;
  /** L'enveloppe n'a pas pu être ouverte avec la clé courante. */
  illisible: boolean;
  /** Retiré par son auteur : il n'y a plus de texte, seulement la trace. */
  retire: boolean;
  reactions: readonly ReactionLisible[];
  /**
   * Note vocale, sans son audio.
   *
   * Elle n'est pas déchiffrée ici : ouvrir chaque audio du fil écrirait sur le
   * disque autant de fichiers qu'il y a de notes, y compris celles qu'on ne va
   * pas écouter. C'est le lecteur qui la charge, au moment où on appuie.
   */
  vocal?: { dureeS: number };
  /** Pas encore confirmé par le serveur. */
  envoi?: EtatEnvoi;
}

/** Ouvert avant le premier affichage : un peu plus d'un écran de bulles. */
const PREMIER_LOT = 40;

/** Durée d'une tranche de travail : sous la durée d'une image. */
const TRANCHE_MS = 8;

const VIDE: MessageLisible[] = [];

const ouvreur = creerOuvreur<MessageScelle, MessageLisible, Uint8Array | undefined>(
  ouvrirLeMessage,
);
const ouvreurAnnexes = creerOuvreur<
  MessageScelle,
  MessageLisible,
  Uint8Array | undefined
>(ouvrirLeMessage);

/** Les messages épinglés ou cités dont la page n'est pas chargée. */
export function useAnnexesLisibles(): ReadonlyMap<string, MessageLisible> {
  const annexes = useChat((e) => e.annexes);
  const cle = useCle((e) => e.cle);
  return useMemo(() => {
    if (!cle) return new Map();
    const { fil } = ouvreurAnnexes.lire(Object.values(annexes), cle, Infinity);
    return new Map(fil.map((m) => [m.id, m]));
  }, [annexes, cle]);
}

/**
 * Le fil déchiffré, du plus ancien au plus récent.
 *
 * Il commence par les derniers messages, et s'allonge vers le passé dès que
 * le reste est ouvert. Un message inchangé garde le même objet d'un rendu à
 * l'autre, et le fil le même tableau.
 */
export function useFilLisible(): MessageLisible[] {
  const messages = useChat((e) => e.messages);
  const { autre, cle, echec } = useCle();
  /** La clé arrive : dire « illisible » maintenant serait faux. */
  const enAttente = !!autre && !cle && !echec;
  const [passe, setPasse] = useState(0);

  const lecture = useMemo(
    () =>
      enAttente
        ? { fil: VIDE, complet: true }
        : ouvreur.lire(messages, cle, PREMIER_LOT),
    // `passe` relance la lecture quand le reste du fil vient d'être ouvert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [messages, cle, enAttente, passe],
  );

  useEffect(() => {
    if (lecture.complet) return;
    const continuer = () => {
      if (ouvreur.avancer(messages, cle, TRANCHE_MS)) setPasse((n) => n + 1);
      else minuterie = setTimeout(continuer, 0);
    };
    let minuterie = setTimeout(continuer, 50);
    return () => clearTimeout(minuterie);
  }, [lecture, messages, cle]);

  return lecture.fil;
}

/** Ouvre un message, en reprenant le texte déjà ouvert s'il n'a pas changé. */
function ouvrirLeMessage(
  m: MessageScelle,
  cle: Uint8Array | undefined,
  precedent?: { source: MessageScelle; lisible: MessageLisible },
): MessageLisible {
  // Un message retiré n'a plus d'enveloppe à ouvrir : essayer produirait un
  // « illisible », qui se lit comme une panne de clé alors que rien n'est
  // cassé.
  if (m.retireLe) {
    return {
      id: m.id,
      auteurId: m.auteurId,
      type: 'texte',
      texte: '',
      envoyeLe: m.envoyeLe,
      luLe: m.luLe,
      illisible: false,
      retire: true,
      reactions: [],
    };
  }

  // Un accusé de lecture ou une réaction ne change pas l'enveloppe.
  const contenu =
    precedent && precedent.source.enveloppe === m.enveloppe
      ? precedent.lisible
      : ouvrirLeContenu(cle, m.enveloppe);

  return {
    id: m.id,
    auteurId: m.auteurId,
    type: contenu.type,
    texte: contenu.texte,
    envoyeLe: m.envoyeLe,
    luLe: m.luLe,
    repondA: contenu.repondA,
    illisible: contenu.illisible,
    retire: false,
    ...(m.vocal ? { vocal: { dureeS: m.vocal.dureeS } } : {}),
    ...(m.envoi ? { envoi: m.envoi.etat } : {}),
    // Une réaction qu'on ne sait plus ouvrir est écartée : afficher un carré
    // vide à côté d'un message n'apprend rien à personne.
    reactions: (m.reactions ?? []).flatMap((r) => {
      const emoji = ouvrir(cle, r.emojiScelle);
      return emoji ? [{ partenaireId: r.partenaireId, emoji }] : [];
    }),
  };
}

type Contenu = Pick<MessageLisible, 'type' | 'texte' | 'repondA' | 'illisible'>;

function ouvrirLeContenu(cle: Uint8Array | undefined, enveloppe: string): Contenu {
  const clair = ouvrir(cle, enveloppe);
  if (clair === undefined) return { type: 'texte', texte: '', illisible: true };

  try {
    const charge = JSON.parse(clair) as {
      type?: TypeMessage;
      texte?: string;
      repondA?: string;
    } | null;
    if (charge?.texte !== undefined) {
      return {
        type: charge.type ?? 'texte',
        texte: charge.texte,
        repondA: charge.repondA,
        illisible: false,
      };
    }
  } catch {
    // Message d'une version antérieure : le clair est le texte.
  }
  return { type: 'texte', texte: clair, illisible: false };
}

// Dès que la clé publique de l'autre est connue, souvent avant même que la
// conversation ne soit ouverte. Placé après `ouvreur`, dont il se sert.
suivreLaCle(useChat.getState().cles?.autre);
useChat.subscribe((e) => suivreLaCle(e.cles?.autre));

export interface PresenceLisible {
  partageActif: boolean;
  mien?: { code: string; note?: string; majLe: string };
  autre?: { code: string; note?: string; majLe: string };
  monHumeur?: { code: string; mot?: string; majLe: string };
  humeurDeLautre?: { code: string; mot?: string; majLe: string };
  checkIns: {
    id: string;
    partenaireId: string;
    lieu: string;
    mot?: string;
    faitLe: string;
  }[];
  alertes: {
    id: string;
    partenaireId: string;
    lieu?: string;
    message?: string;
    etat: 'actif' | 'resolu';
    emiseLe: string;
    vueLe?: string;
  }[];
}

export function usePresenceLisible(): PresenceLisible {
  const vue = usePresence((e) => e.vue);
  const cle = useCle((e) => e.cle);

  return useMemo(() => {
    const statut = (
      s: typeof vue extends undefined ? never : NonNullable<typeof vue>['mien'],
    ) =>
      // Statut retiré : la ligne ne reste que pour l'humeur.
      s && !s.sansStatut
        ? { code: s.code, note: ouvrir(cle, s.noteScellee), majLe: s.majLe }
        : undefined;
    const humeur = (s: NonNullable<typeof vue>['mien']) =>
      s?.humeurCode
        ? {
            code: s.humeurCode,
            mot: ouvrir(cle, s.motHumeurScelle),
            majLe: s.humeurMajLe ?? s.majLe,
          }
        : undefined;

    return {
      partageActif: vue?.partageActif ?? false,
      mien: statut(vue?.mien),
      autre: statut(vue?.autre),
      monHumeur: humeur(vue?.mien),
      humeurDeLautre: humeur(vue?.autre),
      checkIns: (vue?.checkIns ?? []).map((c) => ({
        id: c.id,
        partenaireId: c.partenaireId,
        lieu: ouvrir(cle, c.lieuScelle) ?? '—',
        mot: ouvrir(cle, c.motScelle),
        faitLe: c.faitLe,
      })),
      alertes: (vue?.alertes ?? []).map((a) => ({
        id: a.id,
        partenaireId: a.partenaireId,
        lieu: ouvrir(cle, a.lieuScelle),
        message: ouvrir(cle, a.messageScelle),
        etat: a.etat,
        emiseLe: a.emiseLe,
        vueLe: a.vueLe,
      })),
    };
  }, [vue, cle]);
}
