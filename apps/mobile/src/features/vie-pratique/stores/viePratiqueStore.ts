/**
 * Pôle ③ — Vie pratique partagée. **Le serveur fait autorité.**
 *
 * Le store ne garde plus de clés de rappels : **le mobile n'émet plus aucun
 * rappel**. C'était une boucle qui ne tournait que l'app ouverte, donc un
 * rappel du matin n'arrivait que si quelqu'un ouvrait l'app — c'est-à-dire à
 * peu près jamais au moment utile. Le planificateur serveur balaie les couples
 * quoi que fassent les deux téléphones.
 *
 * Le cache persisté est un cache d'affichage hors ligne, marqué au nom de la
 * personne pour laquelle il a été chargé. Aucune écriture hors ligne : un
 * événement ajouté sans réseau partirait on ne sait quand, et le partenaire le
 * découvrirait après coup — ou jamais.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CategorieSortie,
  Evenement,
  Initiative,
  Projet,
} from '@lonlonbenu/shared';
import { stockage } from '@/lib/stockage';
import { ErreurApi, messageLisible } from '@/lib/api/erreurs';
import {
  ajouterEvenementServeur,
  ajouterJalonServeur,
  archiverProjetServeur,
  cocherJalonServeur,
  corrigerInitiativeServeur,
  creerProjetServeur,
  deplacerJalonServeur,
  lireViePratique,
  modifierEvenementServeur,
  modifierJalonServeur,
  modifierProjetServeur,
  programmerInitiativeServeur,
  proposerInitiativeServeur,
  revenirSurInitiativeServeur,
  supprimerEvenementServeur,
  supprimerInitiativeServeur,
  supprimerJalonServeur,
  supprimerProjetServeur,
  vivreInitiativeServeur,
  type BrouillonEvenement,
  type CorrectionInitiative,
  type SaisieJalon,
  type SaisieProjet,
} from '../api/viePratique.api';

interface EtatViePratique {
  evenements: Evenement[];
  projets: Projet[];
  initiatives: Initiative[];

  cachePour?: string;
  synchroniseeLe?: string;
  chargement: boolean;
  horsLigne: boolean;
  erreur?: string;

  charger: (coupleId: string, moiId: string) => Promise<void>;
  /** À l'ouverture d'une feuille : l'erreur d'avant ne la concerne pas. */
  oublierErreur: () => void;

  ajouterEvenement: (
    coupleId: string,
    moiId: string,
    brouillon: BrouillonEvenement,
  ) => Promise<boolean>;
  modifierEvenement: (
    coupleId: string,
    moiId: string,
    id: string,
    brouillon: BrouillonEvenement,
  ) => Promise<boolean>;
  supprimerEvenement: (
    coupleId: string,
    moiId: string,
    id: string,
  ) => Promise<boolean>;

  creerProjet: (
    coupleId: string,
    moiId: string,
    saisie: SaisieProjet,
  ) => Promise<boolean>;
  modifierProjet: (
    coupleId: string,
    moiId: string,
    projetId: string,
    saisie: SaisieProjet,
  ) => Promise<boolean>;
  supprimerProjet: (
    coupleId: string,
    moiId: string,
    projetId: string,
  ) => Promise<boolean>;
  ajouterJalon: (
    coupleId: string,
    moiId: string,
    projetId: string,
    saisie: SaisieJalon,
  ) => Promise<boolean>;
  cocherJalon: (
    coupleId: string,
    moiId: string,
    projetId: string,
    jalonId: string,
    fait: boolean,
  ) => Promise<boolean>;
  modifierJalon: (
    coupleId: string,
    moiId: string,
    projetId: string,
    jalonId: string,
    saisie: SaisieJalon,
  ) => Promise<boolean>;
  deplacerJalon: (
    coupleId: string,
    moiId: string,
    projetId: string,
    jalonId: string,
    sens: 'haut' | 'bas',
  ) => Promise<boolean>;
  supprimerJalon: (
    coupleId: string,
    moiId: string,
    projetId: string,
    jalonId: string,
  ) => Promise<boolean>;
  archiverProjet: (
    coupleId: string,
    moiId: string,
    projetId: string,
    archive: boolean,
  ) => Promise<boolean>;

  proposerInitiative: (
    coupleId: string,
    moiId: string,
    titre: string,
    categorie: CategorieSortie,
  ) => Promise<boolean>;
  programmerInitiative: (
    coupleId: string,
    moiId: string,
    id: string,
    prevuePour: string,
  ) => Promise<boolean>;
  vivreInitiative: (
    coupleId: string,
    moiId: string,
    id: string,
    souvenir?: string,
  ) => Promise<boolean>;
  corrigerInitiative: (
    coupleId: string,
    moiId: string,
    id: string,
    correction: CorrectionInitiative,
  ) => Promise<boolean>;
  revenirSurInitiative: (
    coupleId: string,
    moiId: string,
    id: string,
    action: 'deprogrammer' | 'rouvrir',
  ) => Promise<boolean>;
  supprimerInitiative: (
    coupleId: string,
    moiId: string,
    id: string,
  ) => Promise<boolean>;

  vider: () => void;
}

export const useViePratique = create<EtatViePratique>()(
  persist(
    (set, get) => {
      const relire = async (coupleId: string, moiId: string) => {
        const vue = await lireViePratique(coupleId);
        set({
          ...vue,
          cachePour: moiId,
          synchroniseeLe: new Date().toISOString(),
          horsLigne: false,
          erreur: undefined,
        });
      };

      /** Serveur d'abord, état ensuite. Aucune écriture optimiste. */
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
          // L'autre l'a supprimé entre-temps : on relit, pour ne pas laisser à
          // l'écran un élément qui n'existe plus.
          if (erreur instanceof ErreurApi && erreur.genre === 'introuvable') {
            await relire(coupleId, moiId).catch(() => undefined);
          }
          set({
            erreur:
              erreur instanceof ErreurApi && erreur.genre === 'hors_ligne'
                ? 'Sans connexion, rien ne peut être enregistré. Votre saisie est restée dans le champ.'
                : messageLisible(erreur),
          });
          return false;
        }
      };

      /** Déjà supprimé par l'autre : c'est ce qu'on voulait, rien à signaler. */
      const effacer = (
        coupleId: string,
        moiId: string,
        operation: () => Promise<unknown>,
      ) =>
        ecrire(coupleId, moiId, () =>
          operation().catch((erreur) => {
            if (erreur instanceof ErreurApi && erreur.genre === 'introuvable')
              return;
            throw erreur;
          }),
        );

      return {
        evenements: [],
        projets: [],
        initiatives: [],
        chargement: false,
        horsLigne: false,

        oublierErreur: () => set({ erreur: undefined }),

        async charger(coupleId, moiId) {
          if (get().cachePour && get().cachePour !== moiId) {
            set({
              evenements: [],
              projets: [],
              initiatives: [],
              cachePour: moiId,
              synchroniseeLe: undefined,
            });
          }

          set({ chargement: true, erreur: undefined });
          try {
            await relire(coupleId, moiId);
          } catch (erreur) {
            if (erreur instanceof ErreurApi && erreur.genre === 'hors_ligne') {
              set({ horsLigne: true });
            } else {
              set({
                erreur: messageLisible(erreur),
                evenements: [],
                projets: [],
                initiatives: [],
              });
            }
          } finally {
            set({ chargement: false });
          }
        },

        ajouterEvenement: (coupleId, moiId, brouillon) =>
          ecrire(coupleId, moiId, () =>
            ajouterEvenementServeur(coupleId, brouillon),
          ),
        modifierEvenement: (coupleId, moiId, id, brouillon) =>
          ecrire(coupleId, moiId, () =>
            modifierEvenementServeur(coupleId, id, brouillon),
          ),
        supprimerEvenement: (coupleId, moiId, id) =>
          effacer(coupleId, moiId, () => supprimerEvenementServeur(coupleId, id)),

        creerProjet: (coupleId, moiId, saisie) =>
          ecrire(coupleId, moiId, () => creerProjetServeur(coupleId, saisie)),
        modifierProjet: (coupleId, moiId, projetId, saisie) =>
          ecrire(coupleId, moiId, () =>
            modifierProjetServeur(coupleId, projetId, saisie),
          ),
        supprimerProjet: (coupleId, moiId, projetId) =>
          effacer(coupleId, moiId, () =>
            supprimerProjetServeur(coupleId, projetId),
          ),
        ajouterJalon: (coupleId, moiId, projetId, saisie) =>
          ecrire(coupleId, moiId, () =>
            ajouterJalonServeur(coupleId, projetId, saisie),
          ),
        cocherJalon: (coupleId, moiId, projetId, jalonId, fait) =>
          ecrire(coupleId, moiId, () =>
            cocherJalonServeur(coupleId, projetId, jalonId, fait),
          ),
        modifierJalon: (coupleId, moiId, projetId, jalonId, saisie) =>
          ecrire(coupleId, moiId, () =>
            modifierJalonServeur(coupleId, projetId, jalonId, saisie),
          ),
        deplacerJalon: (coupleId, moiId, projetId, jalonId, sens) =>
          ecrire(coupleId, moiId, () =>
            deplacerJalonServeur(coupleId, projetId, jalonId, sens),
          ),
        supprimerJalon: (coupleId, moiId, projetId, jalonId) =>
          effacer(coupleId, moiId, () =>
            supprimerJalonServeur(coupleId, projetId, jalonId),
          ),
        archiverProjet: (coupleId, moiId, projetId, archive) =>
          ecrire(coupleId, moiId, () =>
            archiverProjetServeur(coupleId, projetId, archive),
          ),

        proposerInitiative: (coupleId, moiId, titre, categorie) =>
          ecrire(coupleId, moiId, () =>
            proposerInitiativeServeur(coupleId, titre, categorie),
          ),
        programmerInitiative: (coupleId, moiId, id, prevuePour) =>
          ecrire(coupleId, moiId, () =>
            programmerInitiativeServeur(coupleId, id, prevuePour),
          ),
        vivreInitiative: (coupleId, moiId, id, souvenir) =>
          ecrire(coupleId, moiId, () =>
            vivreInitiativeServeur(coupleId, id, souvenir),
          ),
        corrigerInitiative: (coupleId, moiId, id, correction) =>
          ecrire(coupleId, moiId, () =>
            corrigerInitiativeServeur(coupleId, id, correction),
          ),
        revenirSurInitiative: (coupleId, moiId, id, action) =>
          ecrire(coupleId, moiId, () =>
            revenirSurInitiativeServeur(coupleId, id, action),
          ),
        supprimerInitiative: (coupleId, moiId, id) =>
          effacer(coupleId, moiId, () => supprimerInitiativeServeur(coupleId, id)),

        vider: () =>
          set({
            evenements: [],
            projets: [],
            initiatives: [],
            cachePour: undefined,
            synchroniseeLe: undefined,
            horsLigne: false,
            erreur: undefined,
          }),
      };
    },
    {
      name: 'lonlonbenu.vie-pratique',
      storage: stockage,
      partialize: (e) => ({
        evenements: e.evenements,
        projets: e.projets,
        initiatives: e.initiatives,
        cachePour: e.cachePour,
        synchroniseeLe: e.synchroniseeLe,
      }),
    },
  ),
);
