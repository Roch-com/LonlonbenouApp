/**
 * Pôle ④ — Cycle & fertilité. **Le serveur fait autorité.**
 *
 * Le store ne calcule plus rien et ne filtre plus rien : il range la réponse
 * du serveur telle quelle. `vuePartenaire` est exécuté côté serveur, si bien
 * que la vue du partenaire ne contient que ce que la personne concernée a
 * ouvert — le reste n'existe pas, pas même en mémoire sur son téléphone.
 *
 * Ce qu'elle a ouvert, justement, **n'est jamais écrit dans le cache** : elle
 * peut le refermer à tout moment, et un téléphone hors ligne continuerait à
 * l'afficher. C'est aussi ce qu'elle ressent *aujourd'hui* : demain, un cache
 * le dirait encore.
 *
 * Le cache persisté suit la même règle que celui des axes : **cache
 * d'affichage, jamais source de vérité**, marqué au nom de la personne pour
 * laquelle il a été mis en forme, et jeté à la moindre différence. Aucune
 * écriture hors ligne : une saisie de règles partie on ne sait quand fausserait
 * les prévisions sans qu'on sache pourquoi.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Intensite,
  JourneeCycle,
  NiveauCycle,
  OuvertureCycle,
  Regles,
  TypeSymptome,
} from '@lonlonbenu/shared';
import { stockage } from '@/lib/stockage';
import { detacher, sansMasques, supprimerAvecRetour } from '@/lib/suppression';
import { ErreurApi, messageLisible } from '@/lib/api/erreurs';
import {
  arreterCycleServeur,
  declarerPorteuse,
  definirDesirEnfantServeur,
  definirDureeServeur,
  definirNiveauServeur,
  definirOuvertureServeur,
  definirRappelsServeur,
  enregistrerReglesServeur,
  lireCycle,
  modifierReglesServeur,
  noterJourneeServeur,
  noterSymptomeServeur,
  retirerSymptomeServeur,
  supprimerReglesServeur,
  type VueCycleServeur,
} from '../api/cycle.api';

/** La vue telle qu'elle peut dormir sur le téléphone du partenaire. */
function sansDetails(vue?: VueCycleServeur): VueCycleServeur | undefined {
  if (
    vue?.role !== 'partenaire' ||
    !('details' in vue.vue || 'ressenti' in vue.vue)
  ) {
    return vue;
  }
  const garde = { ...vue.vue, details: undefined, ressenti: undefined };
  return { role: 'partenaire', vue: garde };
}

/** Change les règles notées. La vue du partenaire n'en porte pas. */
function avecRegles<V extends VueCycleServeur | undefined>(
  vue: V,
  suite: (regles: Regles[]) => Regles[],
): V {
  return vue?.role === 'porteuse' ? { ...vue, regles: suite(vue.regles) } : vue;
}

interface EtatCycleStore {
  vue?: VueCycleServeur;
  cachePour?: string;
  synchroniseeLe?: string;

  chargement: boolean;
  horsLigne: boolean;
  erreur?: string;

  charger: (coupleId: string, moiId: string) => Promise<void>;
  declarer: (
    coupleId: string,
    moiId: string,
    porteuseId: string,
  ) => Promise<boolean>;
  definirNiveau: (
    coupleId: string,
    moiId: string,
    niveau: NiveauCycle,
  ) => Promise<boolean>;
  definirOuverture: (
    coupleId: string,
    moiId: string,
    ouverture: OuvertureCycle,
    actif: boolean,
  ) => Promise<boolean>;
  definirDuree: (
    coupleId: string,
    moiId: string,
    duree: number | undefined,
  ) => Promise<boolean>;
  enregistrerRegles: (
    coupleId: string,
    moiId: string,
    debutLe: string,
    finLe?: string,
  ) => Promise<boolean>;
  modifierRegles: (
    coupleId: string,
    moiId: string,
    id: string,
    debutLe: string,
    finLe?: string,
  ) => Promise<boolean>;
  definirDesirEnfant: (
    coupleId: string,
    moiId: string,
    actif: boolean,
  ) => Promise<boolean>;
  definirRappels: (
    coupleId: string,
    moiId: string,
    actif: boolean,
  ) => Promise<boolean>;
  noterJournee: (
    coupleId: string,
    moiId: string,
    journee: JourneeCycle,
  ) => Promise<boolean>;
  arreter: (coupleId: string, moiId: string) => Promise<boolean>;
  supprimerRegles: (coupleId: string, moiId: string, id: string) => boolean;
  noterSymptome: (
    coupleId: string,
    moiId: string,
    date: string,
    type: TypeSymptome,
    intensite: Intensite,
    note?: string,
  ) => Promise<boolean>;
  retirerSymptome: (
    coupleId: string,
    moiId: string,
    id: string,
  ) => Promise<boolean>;
  vider: () => void;
}

export const useCycle = create<EtatCycleStore>()(
  persist(
    (set, get) => {
      /** Toute lecture passe par le serveur ; le cache ne sert qu'au repli. */
      const relire = async (coupleId: string, moiId: string) => {
        const vue = await lireCycle(coupleId);
        set({
          vue: avecRegles(vue, sansMasques),
          cachePour: moiId,
          synchroniseeLe: new Date().toISOString(),
          horsLigne: false,
          erreur: undefined,
        });
      };

      /** Écriture puis relecture : l'état affiché vient toujours du serveur. */
      const ecrire = async (
        coupleId: string,
        moiId: string,
        operation: () => Promise<unknown>,
      ) => {
        set({ erreur: undefined });
        try {
          await operation();
          await relire(coupleId, moiId);
          return true;
        } catch (erreur) {
          set({
            erreur:
              erreur instanceof ErreurApi && erreur.genre === 'hors_ligne'
                ? 'Sans connexion, rien ne peut être enregistré. Votre saisie est restée dans le champ.'
                : messageLisible(erreur),
          });
          return false;
        }
      };

      return {
        chargement: false,
        horsLigne: false,

        async charger(coupleId, moiId) {
          // Un cache mis en forme pour quelqu'un d'autre n'a rien à faire ici :
          // celui du partenaire et celui de la personne concernée n'ont pas du
          // tout le même contenu.
          if (get().cachePour && get().cachePour !== moiId) {
            set({ vue: undefined, cachePour: moiId, synchroniseeLe: undefined });
          }

          set({ chargement: true, erreur: undefined });
          try {
            await relire(coupleId, moiId);
          } catch (erreur) {
            if (erreur instanceof ErreurApi && erreur.genre === 'hors_ligne') {
              set({ horsLigne: true });
            } else {
              set({ erreur: messageLisible(erreur), vue: undefined });
            }
          } finally {
            set({ chargement: false });
          }
        },

        declarer: (coupleId, moiId, porteuseId) =>
          ecrire(coupleId, moiId, () => declarerPorteuse(coupleId, porteuseId)),

        definirNiveau: (coupleId, moiId, niveau) =>
          ecrire(coupleId, moiId, () => definirNiveauServeur(coupleId, niveau)),

        definirOuverture: (coupleId, moiId, ouverture, actif) =>
          ecrire(coupleId, moiId, () =>
            definirOuvertureServeur(coupleId, ouverture, actif),
          ),

        definirDuree: (coupleId, moiId, duree) =>
          ecrire(coupleId, moiId, () => definirDureeServeur(coupleId, duree)),

        enregistrerRegles: (coupleId, moiId, debutLe, finLe) =>
          ecrire(coupleId, moiId, () =>
            enregistrerReglesServeur(coupleId, debutLe, finLe),
          ),

        modifierRegles: (coupleId, moiId, id, debutLe, finLe) =>
          ecrire(coupleId, moiId, () =>
            modifierReglesServeur(coupleId, id, debutLe, finLe),
          ),

        definirDesirEnfant: (coupleId, moiId, actif) =>
          ecrire(coupleId, moiId, () => definirDesirEnfantServeur(coupleId, actif)),

        definirRappels: (coupleId, moiId, actif) =>
          ecrire(coupleId, moiId, () => definirRappelsServeur(coupleId, actif)),

        noterJournee: (coupleId, moiId, journee) =>
          ecrire(coupleId, moiId, () => noterJourneeServeur(coupleId, journee)),

        arreter: (coupleId, moiId) =>
          ecrire(coupleId, moiId, () => arreterCycleServeur(coupleId)),

        supprimerRegles: (coupleId, moiId, id) =>
          supprimerAvecRetour({
            id,
            libelle: 'Entrée supprimée',
            masquer: () => {
              const { vue } = get();
              const { reste, remettre } = detacher(
                vue?.role === 'porteuse' ? vue.regles : [],
                id,
              );
              set({ vue: avecRegles(vue, () => reste), erreur: undefined });
              return () => {
                if (get().cachePour === moiId) {
                  set((e) => ({ vue: avecRegles(e.vue, remettre) }));
                }
              };
            },
            operation: () => supprimerReglesServeur(coupleId, id),
            apres: () => relire(coupleId, moiId),
          }),

        noterSymptome: (coupleId, moiId, date, type, intensite, note) =>
          ecrire(coupleId, moiId, () =>
            noterSymptomeServeur(coupleId, date, type, intensite, note),
          ),

        retirerSymptome: (coupleId, moiId, id) =>
          ecrire(coupleId, moiId, () => retirerSymptomeServeur(coupleId, id)),

        vider: () =>
          set({
            vue: undefined,
            cachePour: undefined,
            synchroniseeLe: undefined,
            horsLigne: false,
            erreur: undefined,
          }),
      };
    },
    {
      name: 'lonlonbenu.cycle',
      storage: stockage,
      partialize: (e) => ({
        vue: sansDetails(e.vue),
        cachePour: e.cachePour,
        synchroniseeLe: e.synchroniseeLe,
      }),
    },
  ),
);
