/**
 * Pôle ① — Chat du couple. **Serveur pour le routage, appareil pour le sens.**
 *
 * Le serveur fait autorité sur l'existence et l'ordre des messages ; il ne fait
 * autorité sur aucun contenu, parce qu'il n'en a jamais vu. Le déchiffrement a
 * lieu ici, avec une clé dérivée d'un échange X25519 dont la moitié privée n'a
 * jamais quitté le trousseau.
 *
 * Le cache persisté ne contient que des **enveloppes scellées**, telles que le
 * serveur les a rendues. Le clair n'est reconstitué qu'en mémoire, à
 * l'affichage : même si le stockage local était lu, il ne livrerait rien de
 * plus que ce que le serveur possède déjà.
 */
import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DUREE_MAX_VOCAL_S,
  DUREE_MIN_VOCAL_S,
  dureeLisible,
  dureeVocalValide,
  empreinteDeVerification,
  LONGUEUR_NONCE,
  ouvrirMessage,
  scellerMessage,
  type TypeMessage,
} from '@lonlonbenu/shared';
import * as Crypto from 'expo-crypto';
import {
  ajouterAnciens,
  ajouterRecu,
  confirmerEnvoi,
  estProvisoire,
  fusionnerPage,
} from '@/lib/conversation';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import {
  compteCommeEssai,
  estPassagere,
  mettreEnAttente,
  prochainEnvoi,
  tropAncien,
} from '@/lib/envois';
import { detacher, supprimerAvecRetour } from '@/lib/suppression';
import { stockageDiffere } from '@/lib/stockageDiffere';
import { ErreurApi, messageLisible } from '@/lib/api/erreurs';
import {
  envoyerEnveloppe,
  epinglerServeur,
  lireCles,
  lireEpingleServeur,
  lireMessagesParIds,
  lirePage,
  marquerLusServeur,
  publierClePublique,
  reagirServeur,
  retirerMessageServeur,
  type ClesDuCouple,
  type EnvoiLocal,
  type EpingleServeur,
  type MessageScelle,
} from '../api/chat.api';
import {
  cleDeMessages,
  connaitreLePasse,
  paireDeLAppareil,
  reprendreLaPaire,
} from '../services/clesMessages';
import {
  adopterVocal,
  garderAudioScelle,
  lireAudioScelle,
  oublierTousLesVocaux,
  oublierVocal,
  scellerEnregistrement,
} from '../services/enregistrementVocal';

export interface RepereNote {
  id?: string;
  jusqua: string;
}

interface EtatChat {
  /** Cache : enveloppes scellées, jamais de clair. Envois en souffrance à la fin. */
  messages: MessageScelle[];
  /** Curseur vers les messages plus anciens. Absent : tout est chargé. */
  curseur?: string;
  /** Instant de la dernière lecture, à l'heure du serveur. */
  synchro?: string;
  /** Messages épinglés ou cités dont la page n'est pas chargée. */
  annexes: Record<string, MessageScelle>;
  /** Non-lus plus anciens que ce qui est chargé. */
  nonLusAnciens: number;
  /**
   * Dernière note douce reçue : aucune n'est plus récente avant `jusqua`.
   * Évite de remonter tout l'historique à chaque ouverture de l'accueil.
   */
  noteRepere?: RepereNote;
  epingle?: EpingleServeur;
  cles?: ClesDuCouple;
  cachePour?: string;
  synchroniseeLe?: string;

  chargement: boolean;
  chargementAnciens: boolean;
  horsLigne: boolean;
  erreur?: string;

  preparerLesCles: (coupleId: string) => Promise<void>;
  /** Pose des clés rendues par le serveur, une fois vérifiées. */
  poserLesCles: (cles: ClesDuCouple) => Promise<void>;
  charger: (coupleId: string, moiId: string) => Promise<void>;
  /** Remonte d'une page. */
  chargerPlus: (coupleId: string) => Promise<void>;
  /** Remonte jusqu'à ce que `assez` soit vrai, ou que tout soit chargé. */
  completer: (
    coupleId: string,
    assez: (messages: readonly MessageScelle[]) => boolean,
  ) => Promise<void>;
  /** Demande des messages désignés, une seule fois chacun. */
  chercherAnnexes: (coupleId: string, ids: readonly string[]) => Promise<void>;
  retenirNote: (repere?: RepereNote) => void;
  /** Retente un envoi resté en échec, ou presse celui qui attend. */
  renvoyer: (coupleId: string, id: string) => Promise<void>;
  /** Fait partir tout ce qui attend le réseau, dans l'ordre d'écriture. */
  reprendreLesEnvois: (coupleId: string, moiId: string) => Promise<void>;
  /** Abandonne un envoi qui n'est pas parti. Il n'existe que sur ce téléphone. */
  supprimerLocal: (id: string) => void;
  /**
   * Pose le message dans le fil, puis l'envoie. Rend faux s'il n'a pas pu
   * être scellé ; un envoi qui échoue ensuite reste dans le fil.
   */
  envoyer: (
    coupleId: string,
    moiId: string,
    texte: string,
    type?: TypeMessage,
    /** Identifiant du message auquel on répond, s'il y en a un. */
    repondA?: string,
  ) => Promise<boolean>;
  marquerLus: (coupleId: string) => Promise<void>;
  /** Retire un message pour les deux. Seul son auteur le peut. */
  retirer: (coupleId: string, id: string) => Promise<boolean>;
  /** Pose, remplace ou retire sa réaction. `undefined` retire. */
  reagir: (coupleId: string, id: string, emoji?: string) => Promise<boolean>;
  /** Épingle un message, ou décroche l'épingle sans identifiant. */
  epingler: (coupleId: string, messageId?: string) => Promise<boolean>;
  /**
   * Intègre un message poussé par le serveur.
   *
   * Remplace s'il est déjà là — un retrait ou une réaction arrivent par le même
   * chemin qu'un message neuf, et portent le même identifiant.
   */
  integrer: (message: MessageScelle) => void;
  /** Intègre une épingle poussée. `undefined` la décroche. */
  integrerEpingle: (epingle?: EpingleServeur) => void;
  /**
   * Envoie une note vocale. `uri` est le fichier produit par le micro : il est
   * scellé ici, puis effacé — l'audio ne part jamais en clair.
   */
  envoyerVocal: (
    coupleId: string,
    moiId: string,
    uri: string,
    dureeS: number,
  ) => Promise<boolean>;
  oublierErreur: () => void;
  vider: () => void;
}

/** Ce qui survit à la fermeture de l'application. */
type CacheChat = Pick<
  EtatChat,
  | 'messages'
  | 'curseur'
  | 'synchro'
  | 'annexes'
  | 'nonLusAnciens'
  | 'noteRepere'
  | 'epingle'
  | 'cles'
  | 'cachePour'
  | 'synchroniseeLe'
>;

/** Le fil et tout ce qui le décrit, à blanc. */
const FIL_VIDE = {
  messages: [] as MessageScelle[],
  curseur: undefined,
  synchro: undefined,
  annexes: {} as Record<string, MessageScelle>,
  nonLusAnciens: 0,
  noteRepere: undefined,
  epingle: undefined,
  synchroniseeLe: undefined,
};

/** Une page tient en un écran ou deux ; les sauts en prennent de plus grandes. */
const PAGE = 50;
const GRANDE_PAGE = 200;
/** Autant que le serveur en rend d'un coup. */
const ANNEXES_MAX = 50;

/** L'audio pèse cent fois le reste : il vit dans ses fichiers, pas ici. */
const sansAudio = (m: MessageScelle): MessageScelle =>
  m.vocal?.audioScelle ? { ...m, vocal: { dureeS: m.vocal.dureeS } } : m;

/**
 * Le cache tel qu'on le retrouve. Un envoi « en cours » ne l'est plus :
 * l'application a été fermée avant la réponse. Il repartira, et le serveur
 * reconnaît à son `idClient` celui qu'il avait déjà reçu.
 */
const reprendreLeCache = (messages: MessageScelle[]): MessageScelle[] =>
  mettreEnAttente(
    messages
      .filter((m) => !estProvisoire(m.id) || m.envoi)
      .map((m) => (estProvisoire(m.id) ? m : sansAudio(m))),
  );

const nonLu = (m: MessageScelle, moiId: string): boolean =>
  m.auteurId !== moiId && !m.luLe && !m.retireLe;

const estHorsLigne = (erreur: unknown): boolean =>
  erreur instanceof ErreurApi && erreur.genre === 'hors_ligne';

const SANS_CLE = 'Votre partenaire n’a pas encore ouvert la conversation.';

export const useChat = create<EtatChat>()(
  persist(
    (set, get) => {
      let preparation: Promise<void> | undefined;
      let chargementEnVol: { pour: string; promesse: Promise<void> } | undefined;

      /** Les pages se demandent l'une après l'autre : chacune donne la suivante. */
      let pages: Promise<unknown> = Promise.resolve();
      /** Les envois aussi, pour arriver dans l'ordre où on les a écrits. */
      let envois: Promise<void> = Promise.resolve();
      /** Annexes déjà demandées : une absence ne se redemande pas en boucle. */
      const demandees = new Set<string>();

      /** Remplace un message connu, où qu'il soit rangé. */
      const remplacer = (recu: MessageScelle) => {
        const message = sansAudio(recu);
        set((e) => ({
          messages: e.messages.map((m) =>
            // Un message programmé garde la place de sa remise.
            m.id === message.id ? { ...message, envoyeLe: m.envoyeLe } : m,
          ),
          ...(e.annexes[message.id]
            ? { annexes: { ...e.annexes, [message.id]: message } }
            : {}),
        }));
        // Le serveur a effacé l'enveloppe ; reste ce qu'on en avait tiré.
        if (message.retireLe) void oublierVocal(message.id);
      };

      const relire = async (coupleId: string, moiId: string) => {
        const avant = get();
        const connusAvant = new Set(avant.messages.map((m) => m.id));
        const depuis = connusAvant.size > 0 ? avant.synchro : undefined;
        const page = await lirePage(coupleId, {
          limite: PAGE,
          depuis,
          avec: Object.keys(avant.annexes)
            .filter((id) => !connusAvant.has(id))
            .slice(-ANNEXES_MAX + 1),
        });
        const pagine = page.instant !== undefined;
        const epingle = pagine
          ? page.epingle
          : await lireEpingleServeur(coupleId).catch(() => get().epingle);
        // Déconnexion ou autre compte entre-temps : cette réponse n'est plus à nous.
        const actuel = get();
        if (actuel.cachePour !== moiId) return;

        const fusion = fusionnerPage(
          { ...page, messages: page.messages.map(sansAudio) },
          { messages: actuel.messages, curseur: actuel.curseur },
          { connusAvant, changementsDemandes: depuis !== undefined },
        );

        // Un vocal dont la réponse s'était perdue : son audio le retrouve.
        const parEnveloppe = new Map(fusion.messages.map((m) => [m.enveloppe, m]));
        for (const m of actuel.messages) {
          const confirme = estProvisoire(m.id) && parEnveloppe.get(m.enveloppe);
          if (confirme && confirme.id !== m.id && m.vocal) {
            void adopterVocal(m.id, confirme.id);
          }
        }

        // Retirée pendant qu'on n'écoutait pas : l'audio gardé ici part aussi.
        const vocaux = new Set(
          actuel.messages.filter((m) => m.vocal).map((m) => m.id),
        );
        for (const m of [...page.messages, ...(page.modifies ?? [])]) {
          if (m.retireLe && vocaux.has(m.id)) void oublierVocal(m.id);
        }

        // Ce qui a été demandé pendant la lecture s'ajoute à ce qu'elle rend.
        const annexes = Object.fromEntries([
          ...Object.entries(actuel.annexes).filter(([id]) => !avant.annexes[id]),
          ...(page.annexes ?? []).map((m) => [m.id, m] as const),
        ]);
        for (const id of Object.keys(avant.annexes)) {
          if (!annexes[id]) demandees.delete(id);
        }

        const dansLaPage = new Set(page.messages.map((m) => m.id));
        const comptes = fusion.messages.filter(
          (m) => nonLu(m, moiId) && (connusAvant.has(m.id) || dansLaPage.has(m.id)),
        ).length;

        set({
          messages: fusion.messages,
          curseur: fusion.curseur,
          synchro: page.instant,
          annexes,
          nonLusAnciens: Math.max(0, (page.nonLus ?? 0) - comptes),
          epingle,
          synchroniseeLe: new Date().toISOString(),
          horsLigne: false,
          erreur: undefined,
        });
      };

      /** Charge la page précédente. Faux s'il n'y a plus rien à charger. */
      const pagePrecedente = async (coupleId: string, limite: number) => {
        const { curseur, cachePour } = get();
        if (!curseur) return false;
        const page = await lirePage(coupleId, { limite, avant: curseur });
        // Une relecture a refait le fil : cette page ne s'y raccorde plus.
        if (get().curseur !== curseur || get().cachePour !== cachePour) return true;
        const anciens = page.messages.map(sansAudio);
        set((e) => ({
          messages: ajouterAnciens(e.messages, anciens),
          curseur: page.suite,
          nonLusAnciens: Math.max(
            0,
            e.nonLusAnciens -
              anciens.filter((m) => cachePour && nonLu(m, cachePour)).length,
          ),
        }));
        return true;
      };

      const remonter = (
        coupleId: string,
        limite: number,
        assez: (messages: readonly MessageScelle[]) => boolean,
      ): Promise<void> => {
        const suite = pages.then(async () => {
          if (!get().curseur || assez(get().messages)) return;
          set({ chargementAnciens: true });
          try {
            while (!assez(get().messages)) {
              if (!(await pagePrecedente(coupleId, limite))) break;
            }
          } catch (erreur) {
            // Le début du fil propose de réessayer.
            if (estHorsLigne(erreur)) set({ horsLigne: true });
          } finally {
            set({ chargementAnciens: false });
          }
        });
        pages = suite;
        return suite;
      };

      const marquerEchec = (id: string) =>
        set((e) => ({
          messages: e.messages.map((m) =>
            m.id === id && m.envoi
              ? { ...m, envoi: { ...m.envoi, etat: 'echec' as const } }
              : m,
          ),
        }));

      const modifierLEnvoi = (
        id: string,
        suite: (m: MessageScelle & { envoi: EnvoiLocal }) => MessageScelle,
      ) =>
        set((e) => ({
          messages: e.messages.map((m) =>
            m.id === id && m.envoi ? suite({ ...m, envoi: m.envoi }) : m,
          ),
        }));

      /**
       * L'autre a changé de téléphone : scellé pour l'ancien, le message
       * arriverait illisible.
       */
      const accorderLaCle = async (
        local: MessageScelle & { envoi: EnvoiLocal },
      ): Promise<MessageScelle & { envoi: EnvoiLocal }> => {
        const autre = get().cles?.autre;
        if (!autre || local.envoi.clePour === autre) return local;
        const ancienne = await cleDeMessages(local.envoi.clePour);
        const clair = ouvrirMessage(ancienne, local.enveloppe);
        const audio = local.vocal ? await lireAudioScelle(local.id) : undefined;
        const audioClair = audio ? ouvrirMessage(ancienne, audio) : undefined;
        const cle = await cleDeMessages(autre);
        if (audioClair) await garderAudioScelle(local.id, sceller(cle, audioClair));
        return {
          ...local,
          enveloppe: sceller(cle, clair),
          envoi: { ...local.envoi, clePour: autre },
        };
      };

      /** Faux si le réseau a lâché : la suite de la file attendra aussi. */
      const expedierUn = async (coupleId: string, depart: MessageScelle) => {
        const { id, envoi } = depart;
        if (!envoi) return true;
        if (envoi.etat === 'attente' && tropAncien(depart.envoyeLe)) {
          marquerEchec(id);
          return true;
        }
        try {
          const local = await accorderLaCle({
            ...depart,
            envoi: { ...envoi, etat: 'en_cours' },
          });
          modifierLEnvoi(id, () => local);
          // Supprimé pendant qu'on le préparait.
          if (!get().messages.some((m) => m.id === id)) return true;
          const audioScelle = local.vocal ? await lireAudioScelle(id) : undefined;
          if (local.vocal && !audioScelle) {
            marquerEchec(id);
            set({ erreur: 'L’enregistrement n’est plus sur ce téléphone.' });
            return true;
          }
          const envoye = await envoyerEnveloppe(coupleId, local.enveloppe, {
            idClient: local.envoi.idClient,
            vocal:
              local.vocal && audioScelle
                ? { audioScelle, dureeS: local.vocal.dureeS }
                : undefined,
          });
          // On remplace au lieu de tout relire : recharger le fil à chaque
          // envoi le ferait rouvrir en entier.
          const confirme = sansAudio({
            ...(local.vocal ? { vocal: local.vocal } : {}),
            ...envoye,
          });
          set((e) => ({
            messages: confirmerEnvoi(e.messages, id, confirme),
            horsLigne: false,
          }));
          // Rien à ranger si le fil a été vidé pendant l'envoi.
          if (local.vocal && get().messages.some((m) => m.id === envoye.id)) {
            void adopterVocal(id, envoye.id);
          }
          return true;
        } catch (erreur) {
          if (estHorsLigne(erreur)) set({ horsLigne: true });
          // L'horloge de la bulle dit l'attente : pas besoin d'un message.
          if (estPassagere(erreur)) {
            if (compteCommeEssai(erreur)) {
              modifierLEnvoi(id, (m) => ({
                ...m,
                envoi: { ...m.envoi, essais: (m.envoi.essais ?? 0) + 1 },
              }));
            }
            return false;
          }
          if (envoi.ephemere) {
            set((e) => ({ messages: e.messages.filter((m) => m.id !== id) }));
          } else {
            marquerEchec(id);
            set({ erreur: messageLisible(erreur) });
          }
          return true;
        }
      };

      /**
       * Vide la file, dans l'ordre d'écriture. Au premier signe que le réseau
       * manque, tout le reste attend : le suivant ne doit pas passer devant.
       */
      const expedier = (coupleId: string, moiId: string): Promise<void> => {
        const suite = envois.then(async () => {
          for (;;) {
            // Un autre compte s'est connecté : ces messages ne sont pas à lui.
            const { cachePour, cles, messages } = get();
            if (cachePour && cachePour !== moiId) return;
            // Scellés sans la bonne clé, ils arriveraient illisibles.
            if (cles?.ailleurs) return;
            if (useSessionServeur.getState().partenaireId !== moiId) return;
            const local = prochainEnvoi(messages, moiId);
            if (!local) return;
            if (!(await expedierUn(coupleId, local))) {
              set((e) => ({ messages: mettreEnAttente(e.messages) }));
              return;
            }
          }
        });
        envois = suite;
        return suite;
      };

      const nouvelEnvoi = (
        moiId: string,
        enveloppe: string,
        clePour: string,
        ephemere = false,
      ): MessageScelle => {
        const idClient = Crypto.randomUUID();
        return {
          id: `local-${idClient}`,
          auteurId: moiId,
          enveloppe,
          envoyeLe: new Date().toISOString(),
          envoi: {
            idClient,
            clePour,
            etat: 'en_cours',
            ...(ephemere ? { ephemere } : {}),
          },
        };
      };

      const sceller = (cle: Uint8Array, clair: string) =>
        scellerMessage(cle, Crypto.getRandomBytes(LONGUEUR_NONCE), clair);

      return {
        messages: [],
        annexes: {},
        nonLusAnciens: 0,
        chargement: false,
        chargementAnciens: false,
        horsLigne: false,

        preparerLesCles(coupleId) {
          const publier = async () => {
            try {
              const paire = await paireDeLAppareil();
              // Republier est sans effet si la clé n'a pas changé, et répare le
              // cas où la première publication avait échoué.
              const cles = await publierClePublique(
                coupleId,
                paire.clePublique,
              ).catch((erreur) => {
                // Mes messages dépendent d'une autre clé : la chercher ici
                // avant de dire qu'elle est ailleurs.
                if (
                  erreur instanceof ErreurApi &&
                  erreur.motif === 'cle_deja_publiee'
                ) {
                  return lireCles(coupleId);
                }
                throw erreur;
              });
              if (
                cles.mienne &&
                cles.mienne !== paire.clePublique &&
                (await reprendreLaPaire(cles.mienne))
              ) {
                await get().poserLesCles(
                  await publierClePublique(coupleId, cles.mienne),
                );
              } else {
                await get().poserLesCles(cles);
              }
            } catch (erreur) {
              if (!(erreur instanceof ErreurApi && erreur.genre === 'hors_ligne')) {
                set({ erreur: messageLisible(erreur) });
              }
            }
          };
          const promesse = publier().finally(() => {
            if (preparation === promesse) preparation = undefined;
          });
          preparation = promesse;
          return promesse;
        },

        async poserLesCles(cles) {
          const { clePublique } = await paireDeLAppareil();
          const passeChange = connaitreLePasse(cles.autresAnciennes, cles.rendues);
          if (passeChange && get().cles?.autre === cles.autre) {
            // Même clé, mais plus de passé : tous les écrans la relâchent, puis
            // la reprennent et rouvrent ce qu'ils disaient illisible.
            set({ cles: { ...cles, autre: undefined, echangePret: false } });
            await new Promise((suite) => setTimeout(suite, 50));
          }
          // Sans la bonne moitié privée, la clé de l'autre ne servirait qu'à
          // sceller ce que personne ne pourrait ouvrir. On fait comme si elle
          // n'était pas là : tous les écrans savent déjà attendre.
          set({
            cles:
              !cles.mienne || cles.mienne === clePublique
                ? cles
                : {
                    mienne: cles.mienne,
                    echangePret: false,
                    ailleurs: true,
                    ...(cles.secoursLe ? { secoursLe: cles.secoursLe } : {}),
                  },
          });
        },

        charger(coupleId, moiId) {
          // L'accueil et la conversation demandent souvent la même lecture au
          // même moment.
          const pour = `${coupleId}/${moiId}`;
          if (chargementEnVol?.pour === pour) return chargementEnVol.promesse;

          const lire = async () => {
            const { cachePour } = get();
            if (cachePour && cachePour !== moiId) {
              // Les envois en souffrance d'un autre compte partent avec lui.
              await oublierTousLesVocaux();
              demandees.clear();
              set(FIL_VIDE);
            }
            if (cachePour !== moiId) set({ cachePour: moiId });

            set({ chargement: true, erreur: undefined });
            try {
              await Promise.all([
                // Après la publication en cours : lues avant, elles
                // ignoreraient la clé qu'on vient de déposer.
                Promise.resolve(preparation)
                  .then(() => lireCles(coupleId))
                  .then((cles) => get().poserLesCles(cles)),
                relire(coupleId, moiId),
              ]);
            } catch (erreur) {
              const genre = erreur instanceof ErreurApi ? erreur.genre : undefined;
              if (get().cachePour !== moiId) return;
              if (genre === 'hors_ligne') {
                set({ horsLigne: true });
              } else {
                set({
                  horsLigne: false,
                  erreur: messageLisible(erreur),
                  // Un accès retiré efface le fil. Une panne du serveur, non :
                  // elle vidait la conversation sous les yeux.
                  ...(genre === 'interdit' ? FIL_VIDE : {}),
                });
              }
            } finally {
              set({ chargement: false });
            }
          };

          const promesse = lire().finally(() => {
            if (chargementEnVol?.promesse === promesse) chargementEnVol = undefined;
          });
          chargementEnVol = { pour, promesse };
          return promesse;
        },

        chargerPlus(coupleId) {
          const { curseur } = get();
          // Une page a pu arriver pendant l'attente : une seule suffit.
          return remonter(coupleId, PAGE, () => get().curseur !== curseur);
        },

        completer: (coupleId, assez) => remonter(coupleId, GRANDE_PAGE, assez),

        retenirNote: (noteRepere) => set({ noteRepere }),

        async chercherAnnexes(coupleId, ids) {
          const { annexes, cachePour } = get();
          const manquantes = [...new Set(ids)]
            .filter((id) => !annexes[id] && !demandees.has(id))
            .slice(0, ANNEXES_MAX);
          if (manquantes.length === 0) return;
          for (const id of manquantes) demandees.add(id);
          try {
            const recues = await lireMessagesParIds(coupleId, manquantes);
            if (get().cachePour !== cachePour) return;
            set((e) => ({
              annexes: {
                ...e.annexes,
                ...Object.fromEntries(recues.map((m) => [m.id, sansAudio(m)])),
              },
            }));
          } catch {
            for (const id of manquantes) demandees.delete(id);
          }
        },

        async envoyer(coupleId, moiId, texte, type = 'texte', repondA) {
          const propre = texte.trim();
          if (!propre) return false;

          const autre = get().cles?.autre;
          if (!autre) {
            set({ erreur: SANS_CLE });
            return false;
          }

          set({ erreur: undefined });
          try {
            const cle = await cleDeMessages(autre);
            // Le type et la référence de réponse entrent dans l'enveloppe : le
            // serveur n'a pas à savoir si c'est une note douce, ni quel
            // message répond à quel autre. Cette dernière information paraît
            // anodine — un simple identifiant — mais elle dessine la
            // structure de la conversation, qui se lit sans le texte.
            const charge = JSON.stringify({ type, texte: propre, repondA });
            // Le message paraît dans le fil **avant** la réponse du serveur :
            // sans rien voir bouger, on réappuyait, et il partait plusieurs fois.
            // La trace d'un appel ne se renvoie pas plus tard : elle s'efface.
            const local = nouvelEnvoi(
              moiId,
              sceller(cle, charge),
              autre,
              type === 'appel',
            );
            set((e) => ({ messages: [...e.messages, local] }));
            void expedier(coupleId, moiId);
            return true;
          } catch (erreur) {
            set({ erreur: messageLisible(erreur) });
            return false;
          }
        },

        async renvoyer(coupleId, id) {
          const local = get().messages.find((m) => m.id === id);
          if (!local?.envoi) return;
          set({ erreur: undefined });
          if (local.envoi.etat === 'echec') {
            // Au bas du fil : il part maintenant, pas à l'heure où il a échoué.
            const repris: MessageScelle = {
              ...local,
              envoyeLe: new Date().toISOString(),
              envoi: { ...local.envoi, etat: 'en_cours' },
            };
            set((e) => ({
              messages: [...e.messages.filter((m) => m.id !== id), repris],
            }));
          }
          await expedier(coupleId, local.auteurId);
        },

        reprendreLesEnvois: (coupleId, moiId) => expedier(coupleId, moiId),

        supprimerLocal(id) {
          if (!estProvisoire(id)) return;
          const { cachePour, messages } = get();
          // Déjà en route : l'effacer ici le laisserait arriver en face.
          if (messages.find((m) => m.id === id)?.envoi?.etat === 'en_cours') {
            set({ erreur: 'Ce message est en train de partir.' });
            return;
          }
          supprimerAvecRetour({
            id,
            libelle: 'Message supprimé',
            masquer: () => {
              const { reste, remettre } = detacher(get().messages, id);
              set({ messages: reste });
              return () => {
                if (get().cachePour === cachePour) {
                  set((e) => ({ messages: remettre(e.messages) }));
                }
              };
            },
            operation: () => oublierVocal(id),
          });
        },

        async marquerLus(coupleId) {
          // Tout de suite à l'écran, puis au serveur. L'inverse laissait la
          // pastille affichée jusqu'à la relecture suivante — trente secondes
          // pendant lesquelles un message sous les yeux restait « à lire ».
          const moiId = get().cachePour;
          const maintenant = new Date().toISOString();
          const aMarquer = (m: MessageScelle) => m.auteurId !== moiId && !m.luLe;
          if (moiId && (get().nonLusAnciens > 0 || get().messages.some(aMarquer))) {
            set((e) => ({
              nonLusAnciens: 0,
              messages: e.messages.map((m) =>
                aMarquer(m) ? { ...m, luLe: maintenant } : m,
              ),
            }));
          }
          try {
            await marquerLusServeur(coupleId);
          } catch {
            // Repartira à la prochaine ouverture.
          }
        },

        async retirer(coupleId, id) {
          try {
            remplacer(await retirerMessageServeur(coupleId, id));
            // Retirer un message épinglé décroche l'épingle côté serveur : on
            // suit, sinon le bandeau resterait sur un message qui n'est plus.
            if (get().epingle?.messageId === id) set({ epingle: undefined });
            return true;
          } catch (erreur) {
            set({ erreur: messageLisible(erreur) });
            return false;
          }
        },

        async reagir(coupleId, id, emoji) {
          try {
            if (emoji === undefined) {
              remplacer(await reagirServeur(coupleId, id));
              return true;
            }
            // Même clé que les messages : une réaction est du texte écrit
            // dans la conversation, elle se scelle comme le reste.
            const autre = get().cles?.autre;
            if (!autre) {
              set({
                erreur: SANS_CLE,
              });
              return false;
            }
            const cle = await cleDeMessages(autre);
            const nonce = Crypto.getRandomBytes(LONGUEUR_NONCE);
            remplacer(
              await reagirServeur(coupleId, id, scellerMessage(cle, nonce, emoji)),
            );
            return true;
          } catch (erreur) {
            set({ erreur: messageLisible(erreur) });
            return false;
          }
        },

        async envoyerVocal(coupleId, moiId, uri, dureeS) {
          if (!dureeVocalValide(dureeS)) {
            set({
              erreur: `Une note vocale dure entre ${DUREE_MIN_VOCAL_S} seconde et ${dureeLisible(DUREE_MAX_VOCAL_S)}.`,
            });
            return false;
          }

          const autre = get().cles?.autre;
          if (!autre) {
            set({ erreur: SANS_CLE });
            return false;
          }

          set({ erreur: undefined });
          try {
            const cle = await cleDeMessages(autre);
            const audioScelle = await scellerEnregistrement(cle, uri);

            // Le message porte quand même une enveloppe de texte : elle dit
            // le type, comme pour les notes douces, et garde un fil homogène
            // pour tout ce qui ne sait pas lire une note vocale.
            const charge = JSON.stringify({ type: 'vocal', texte: '' });
            const local: MessageScelle = {
              ...nouvelEnvoi(moiId, sceller(cle, charge), autre),
              vocal: { dureeS: Math.round(dureeS) },
            };
            // Sur le disque d'abord : c'est de là que part l'envoi, et le
            // seul exemplaire tant que le serveur n'a pas répondu.
            await garderAudioScelle(local.id, audioScelle);
            set((e) => ({ messages: [...e.messages, local] }));
            void expedier(coupleId, moiId);
            return true;
          } catch (erreur) {
            set({ erreur: messageLisible(erreur) });
            return false;
          }
        },

        integrer(recu) {
          const { messages, annexes, curseur } = get();
          if (annexes[recu.id] || messages.some((m) => m.id === recu.id)) {
            remplacer(recu);
            return;
          }
          // Un retrait ou une réaction sur un message qu'on n'a pas chargé :
          // l'ajouter le mettrait au bas du fil. Il viendra avec sa page.
          const premier = messages[0];
          if (curseur && premier && recu.envoyeLe < premier.envoyeLe) return;
          if (recu.vocal?.audioScelle) {
            void garderAudioScelle(recu.id, recu.vocal.audioScelle).catch(
              () => undefined,
            );
          }
          set((e) => ({ messages: ajouterRecu(e.messages, sansAudio(recu)) }));
        },

        integrerEpingle(epingle) {
          set({ epingle });
        },

        async epingler(coupleId, messageId) {
          try {
            set({ epingle: await epinglerServeur(coupleId, messageId) });
            return true;
          } catch (erreur) {
            set({ erreur: messageLisible(erreur) });
            return false;
          }
        },

        oublierErreur: () => set({ erreur: undefined }),

        vider: () => {
          demandees.clear();
          set({
            ...FIL_VIDE,
            cles: undefined,
            cachePour: undefined,
            horsLigne: false,
            erreur: undefined,
          });
        },
      };
    },
    {
      name: 'lonlonbenu.chat',
      storage: stockageDiffere<CacheChat>(),
      merge: (persiste, courant) => {
        const cache = (persiste ?? {}) as Partial<CacheChat>;
        connaitreLePasse(cache.cles?.autresAnciennes, cache.cles?.rendues);
        return {
          ...courant,
          ...cache,
          messages: reprendreLeCache(cache.messages ?? courant.messages),
        };
      },
      partialize: (e): CacheChat => ({
        messages: e.messages,
        curseur: e.curseur,
        synchro: e.synchro,
        annexes: e.annexes,
        nonLusAnciens: e.nonLusAnciens,
        noteRepere: e.noteRepere,
        epingle: e.epingle,
        cles: e.cles,
        cachePour: e.cachePour,
        synchroniseeLe: e.synchroniseeLe,
      }),
    },
  ),
);

/**
 * Nombre de vérification, à comparer de vive voix.
 * C'est la seule parade contre un serveur qui substituerait une clé publique.
 */
export function useNombreDeVerification(): string | undefined {
  const mienne = useChat((e) => e.cles?.mienne);
  const autre = useChat((e) => e.cles?.autre);
  return useMemo(
    () => (mienne && autre ? empreinteDeVerification(mienne, autre) : undefined),
    [mienne, autre],
  );
}

export function useMessagesNonLus(moiId: string): number {
  return useChat((e) =>
    // Tant qu'on ne sait pas qui l'on est, on ne compte rien : comparer à une
    // identité vide faisait passer ses propres envois pour des non lus.
    moiId ? e.messages.filter((m) => nonLu(m, moiId)).length + e.nonLusAnciens : 0,
  );
}
