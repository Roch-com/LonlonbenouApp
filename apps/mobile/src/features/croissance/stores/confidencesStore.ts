/**
 * Pôle ② — Espace de confidences. **Modèle hybride, et c'est délibéré.**
 *
 * Contrairement aux axes et au cycle, le serveur n'est pas la seule source de
 * vérité ici : il l'est pour ce qui a été **envoyé**, mais les brouillons
 * restent entièrement locaux.
 *
 * Une lettre en cours d'écriture n'est pas une donnée du couple, c'est une
 * pensée en train de se former. La faire transiter « pour la sauvegarder » la
 * déposerait sur un serveur, dans des sauvegardes, dans des journaux — alors
 * qu'elle pourrait ne jamais être envoyée. Elle reste donc sur l'appareil,
 * chiffrée au repos par le coffre, jusqu'au geste d'envoi.
 *
 * L'envoi suit un ordre qui ne perd rien : **serveur d'abord, brouillon effacé
 * ensuite**. Si le réseau tombe au mauvais moment, le brouillon est toujours
 * là ; l'inverse aurait pu faire disparaître un texte sans l'avoir transmis.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  etatDiffere,
  nonLues,
  type Confidence,
  type TypeConfidence,
} from '@lonlonbenu/shared';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { identifiant, stockage } from '@/lib/stockage';
import { detacher, supprimerAvecRetour } from '@/lib/suppression';
import { ErreurApi, messageLisible } from '@/lib/api/erreurs';
import {
  cleDuCouple,
  ouvrirOuLaisser,
  sceller,
} from '../services/scellementConfidences';
import {
  envoyerConfidence,
  listerConfidences,
  marquerLueServeur,
  masquerServeur,
  reagirServeur,
} from '../api/confidences.api';

/** Brouillon local. Il n'a volontairement aucun équivalent côté serveur. */
export interface Brouillon {
  id: string;
  titre?: string;
  texte: string;
  creeLe: string;
  majLe: string;
  /**
   * Instant où la personne a demandé à différer l'envoi de 24 h (§8.6).
   *
   * Absent = la lettre part quand elle veut. Le délai protège de ce qui
   * s'écrit à chaud, pas de l'élan : on ne l'impose pas.
   */
  differeDepuis?: string;
}

interface EtatConfidences {
  /** Envoyées, filtrées par le serveur. */
  confidences: Confidence[];
  /** Brouillons — locaux, jamais transmis. */
  brouillons: Brouillon[];

  cachePour?: string;
  synchroniseeLe?: string;
  chargement: boolean;
  horsLigne: boolean;
  erreur?: string;

  charger: (coupleId: string, moiId: string) => Promise<void>;
  offrirGratitude: (
    coupleId: string,
    moiId: string,
    texte: string,
  ) => Promise<boolean>;

  commencerLettre: (titre: string, texte: string) => string;
  modifierLettre: (id: string, titre: string, texte: string) => void;
  supprimerBrouillon: (id: string) => void;
  /** Met la lettre de côté pour 24 h, ou lève le délai. */
  differerLettre: (id: string, differer: boolean) => void;
  /** Le seul chemin par lequel une lettre quitte l'appareil. */
  envoyerLettre: (coupleId: string, moiId: string, id: string) => Promise<boolean>;

  marquerLue: (coupleId: string, moiId: string, id: string) => Promise<void>;
  /** Réagit à une confidence reçue. Sans emoji, retire sa réaction. */
  reagir: (
    coupleId: string,
    moiId: string,
    id: string,
    emoji?: string,
  ) => Promise<boolean>;
  /** Range une confidence hors de sa vue, ou la ressort. L'autre n'en sait rien. */
  masquer: (
    coupleId: string,
    moiId: string,
    id: string,
    masquee: boolean,
  ) => Promise<boolean>;
  vider: () => void;
}

/**
 * Sans clé de couple, rien ne part : le clair n'est jamais une solution de
 * repli. Le message décrit ce qu'il faut faire plutôt que ce qui a échoué.
 */
const MESSAGE_SANS_CLE =
  'Ouvrez la conversation une fois sur chacun de vos téléphones : c’est là que vos clés de chiffrement s’échangent, et elles servent aussi à vos confidences.';

export const useConfidences = create<EtatConfidences>()(
  persist(
    (set, get) => {
      const relire = async (coupleId: string, moiId: string) => {
        const scellees = await listerConfidences(coupleId);
        // Le clair n'existe qu'ici, après ouverture locale : ni le serveur ni
        // le cache disque ne détiennent le texte offert.
        const cle = await cleDuCouple();
        const confidences = scellees.map((c) => ({
          ...c,
          texte: ouvrirOuLaisser(cle, c.texte),
          titre: c.titre === undefined ? undefined : ouvrirOuLaisser(cle, c.titre),
          reaction:
            c.reaction === undefined
              ? undefined
              : ouvrirOuLaisser(cle, c.reaction) || undefined,
        }));

        set({
          confidences,
          cachePour: moiId,
          synchroniseeLe: new Date().toISOString(),
          horsLigne: false,
          erreur: undefined,
        });
      };

      const signaler = (erreur: unknown, messageHorsLigne: string) => {
        set({
          erreur:
            erreur instanceof ErreurApi && erreur.genre === 'hors_ligne'
              ? messageHorsLigne
              : messageLisible(erreur),
        });
      };

      return {
        confidences: [],
        brouillons: [],
        chargement: false,
        horsLigne: false,

        async charger(coupleId, moiId) {
          if (get().cachePour && get().cachePour !== moiId) {
            // Les brouillons ne changent pas de main : ils appartiennent à
            // l'appareil, pas au compte affiché.
            set({ confidences: [], cachePour: moiId, synchroniseeLe: undefined });
          }

          set({ chargement: true, erreur: undefined });
          try {
            await relire(coupleId, moiId);
          } catch (erreur) {
            if (erreur instanceof ErreurApi && erreur.genre === 'hors_ligne') {
              set({ horsLigne: true });
            } else {
              set({ erreur: messageLisible(erreur), confidences: [] });
            }
          } finally {
            set({ chargement: false });
          }
        },

        async offrirGratitude(coupleId, moiId, texte) {
          const propre = texte.trim();
          if (!propre) return false;

          set({ erreur: undefined });
          const cle = await cleDuCouple();
          if (!cle) {
            set({ erreur: MESSAGE_SANS_CLE });
            return false;
          }

          try {
            await envoyerConfidence(coupleId, 'gratitude', sceller(cle, propre));
            await relire(coupleId, moiId);
            return true;
          } catch (erreur) {
            signaler(
              erreur,
              'Sans connexion, ce merci ne peut pas partir. Il est resté dans le champ.',
            );
            return false;
          }
        },

        commencerLettre(titre, texte) {
          const id = identifiant();
          const maintenant = new Date().toISOString();
          set((e) => ({
            brouillons: [
              {
                id,
                titre: titre.trim() || undefined,
                texte: texte.trim(),
                creeLe: maintenant,
                majLe: maintenant,
              },
              ...e.brouillons,
            ],
          }));
          return id;
        },

        modifierLettre(id, titre, texte) {
          set((e) => ({
            brouillons: e.brouillons.map((b) =>
              b.id === id
                ? {
                    ...b,
                    titre: titre.trim() || undefined,
                    texte: texte.trim(),
                    majLe: new Date().toISOString(),
                  }
                : b,
            ),
          }));
        },

        differerLettre(id, differer) {
          set((e) => ({
            brouillons: e.brouillons.map((b) =>
              b.id === id
                ? {
                    ...b,
                    differeDepuis: differer ? new Date().toISOString() : undefined,
                  }
                : b,
            ),
          }));
        },

        supprimerBrouillon(id) {
          supprimerAvecRetour({
            id,
            libelle: 'Lettre supprimée',
            masquer: () => {
              const { reste, remettre } = detacher(get().brouillons, id);
              set({ brouillons: reste });
              return () => set((e) => ({ brouillons: remettre(e.brouillons) }));
            },
          });
        },

        async envoyerLettre(coupleId, moiId, id) {
          const brouillon = get().brouillons.find((b) => b.id === id);
          if (!brouillon || !brouillon.texte.trim()) return false;

          // Le délai est vérifié ici et pas seulement dans l'interface : c'est
          // toute la fonctionnalité, et un écran contourné la viderait.
          if (!etatDiffere(brouillon.differeDepuis).pret) {
            set({
              erreur:
                'Cette lettre est mise de côté jusqu’à demain. Vous pouvez la modifier ou l’effacer d’ici là.',
            });
            return false;
          }

          set({ erreur: undefined });
          const cle = await cleDuCouple();
          if (!cle) {
            set({ erreur: MESSAGE_SANS_CLE });
            return false;
          }

          try {
            await envoyerConfidence(
              coupleId,
              'lettre',
              sceller(cle, brouillon.texte),
              brouillon.titre ? sceller(cle, brouillon.titre) : undefined,
            );
            // Le brouillon ne disparaît qu'une fois l'envoi confirmé.
            set((e) => ({ brouillons: e.brouillons.filter((b) => b.id !== id) }));
            await relire(coupleId, moiId);
            return true;
          } catch (erreur) {
            signaler(
              erreur,
              'Sans connexion, la lettre ne peut pas partir. Elle reste dans vos brouillons.',
            );
            return false;
          }
        },

        async marquerLue(coupleId, moiId, id) {
          // À l'écran d'abord : la pastille ne doit pas survivre à la lecture.
          set((e) => ({
            confidences: e.confidences.map((c) =>
              c.id === id && !c.luLe ? { ...c, luLe: new Date().toISOString() } : c,
            ),
          }));
          try {
            await marquerLueServeur(coupleId, id);
            await relire(coupleId, moiId);
          } catch {
            // Un accusé de lecture qui n'arrive pas n'est pas une erreur à
            // afficher : il repartira à la prochaine ouverture.
          }
        },

        async reagir(coupleId, moiId, id, emoji) {
          set({ erreur: undefined });
          try {
            const cle = await cleDuCouple();
            if (!cle) {
              set({ erreur: MESSAGE_SANS_CLE });
              return false;
            }
            await reagirServeur(coupleId, id, emoji && sceller(cle, emoji));
            await relire(coupleId, moiId);
            return true;
          } catch (erreur) {
            signaler(
              erreur,
              'Sans connexion, votre réaction ne peut pas partir pour l’instant.',
            );
            return false;
          }
        },

        async masquer(coupleId, moiId, id, masquee) {
          set({ erreur: undefined });
          try {
            await masquerServeur(coupleId, id, masquee);
            await relire(coupleId, moiId);
            return true;
          } catch (erreur) {
            signaler(erreur, 'Pas de connexion. Réessayez dans un instant.');
            return false;
          }
        },

        vider: () =>
          set({
            confidences: [],
            // Les brouillons partent aussi : après une dissociation, il ne doit
            // rien rester, pas même ce qui n'a jamais été envoyé.
            brouillons: [],
            cachePour: undefined,
            synchroniseeLe: undefined,
            horsLigne: false,
            erreur: undefined,
          }),
      };
    },
    {
      name: 'lonlonbenu.confidences',
      storage: stockage,
      partialize: (e) => ({
        confidences: e.confidences,
        brouillons: e.brouillons,
        cachePour: e.cachePour,
        synchroniseeLe: e.synchroniseeLe,
      }),
    },
  ),
);

export function useConfidencesParType(type: TypeConfidence): Confidence[] {
  return useConfidences((e) => e.confidences.filter((c) => c.type === type));
}

/**
 * Confidences reçues et pas encore ouvertes.
 *
 * L'identité est lue ici, et c'est celle **du serveur**. Les écrans passaient
 * la leur, celle de la session locale : les deux ne se ressemblent pas, si bien
 * que chaque confidence envoyée revenait à son auteur comme « à lire ».
 */
export function useConfidencesNonLues(): number {
  const moiId = useSessionServeur((e) => e.partenaireId);
  return useConfidences((e) => (moiId ? nonLues(e.confidences, moiId).length : 0));
}
