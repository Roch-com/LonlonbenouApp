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
import {
  sansLaDate,
  type CategorieSortie,
  type Evenement,
  type Initiative,
  type Jalon,
  type Projet,
} from '@lonlonbenu/shared';
import { stockage } from '@/lib/stockage';
import {
  detacher,
  ENCORE_LA,
  masquesSous,
  sansMasques,
  supprimerAvecRetour,
} from '@/lib/suppression';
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
  modifierUneDateServeur,
  modifierJalonServeur,
  modifierProjetServeur,
  programmerInitiativeServeur,
  proposerInitiativeServeur,
  revenirSurInitiativeServeur,
  supprimerEvenementServeur,
  supprimerUneDateServeur,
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
  /** Sans retour possible : pour un réglage qui se rallume d'un geste. */
  supprimerEvenement: (
    coupleId: string,
    moiId: string,
    id: string,
  ) => Promise<boolean>;
  retirerEvenement: (coupleId: string, moiId: string, id: string) => boolean;
  /** Une seule date d'une série : elle devient un événement à part. */
  modifierUneDate: (
    coupleId: string,
    moiId: string,
    id: string,
    jour: string,
    brouillon: BrouillonEvenement,
  ) => Promise<boolean>;
  retirerUneDate: (
    coupleId: string,
    moiId: string,
    id: string,
    jour: string,
  ) => boolean;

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
  supprimerProjet: (coupleId: string, moiId: string, projetId: string) => boolean;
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
  ) => boolean;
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
  supprimerInitiative: (coupleId: string, moiId: string, id: string) => boolean;

  vider: () => void;
}

/** Ce qui désigne une date d'une série parmi les suppressions en attente. */
const cleDeDate = (id: string, jour = '') => `${id}@${jour}`;

export const useViePratique = create<EtatViePratique>()(
  persist(
    (set, get) => {
      const relire = async (coupleId: string, moiId: string) => {
        const vue = await lireViePratique(coupleId);
        set({
          ...vue,
          evenements: sansMasques(vue.evenements).map((e) =>
            masquesSous(cleDeDate(e.id)).reduce(
              (serie, jour) => sansLaDate(serie, jour) ?? serie,
              e,
            ),
          ),
          projets: sansMasques(vue.projets).map((p) => ({
            ...p,
            jalons: sansMasques(p.jalons),
          })),
          initiatives: sansMasques(vue.initiatives),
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

      /** Disparaît tout de suite, part au serveur quand le délai d'annulation expire. */
      const retirer = (
        coupleId: string,
        moiId: string,
        ou: 'evenements' | 'projets' | 'initiatives',
        id: string,
        libelle: string,
        operation: () => Promise<unknown>,
      ) =>
        supprimerAvecRetour({
          id,
          libelle,
          masquer: () => {
            const { reste, remettre } = detacher<{ id: string }>(get()[ou], id);
            set({ [ou]: reste, erreur: undefined });
            return () => {
              if (get().cachePour === moiId) set({ [ou]: remettre(get()[ou]) });
            };
          },
          operation,
          apres: () => relire(coupleId, moiId),
        });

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
        retirerEvenement: (coupleId, moiId, id) =>
          retirer(coupleId, moiId, 'evenements', id, 'Date supprimée', () =>
            supprimerEvenementServeur(coupleId, id),
          ),
        modifierUneDate: (coupleId, moiId, id, jour, brouillon) =>
          ecrire(coupleId, moiId, () =>
            modifierUneDateServeur(coupleId, id, jour, brouillon),
          ),
        retirerUneDate: (coupleId, moiId, id, jour) =>
          supprimerAvecRetour({
            id: cleDeDate(id, jour),
            libelle: 'Date supprimée',
            masquer: () => {
              const changer = (changement: (e: Evenement) => Evenement) =>
                set({
                  evenements: get().evenements.map((e) =>
                    e.id === id ? changement(e) : e,
                  ),
                  erreur: undefined,
                });
              changer((e) => sansLaDate(e, jour) ?? e);
              return () => {
                if (get().cachePour !== moiId) return;
                changer((e) => ({
                  ...e,
                  datesRetirees: (e.datesRetirees ?? []).filter((d) => d !== jour),
                }));
              };
            },
            operation: async () => {
              await supprimerUneDateServeur(coupleId, id, jour);
              // La série reste, et le serveur sait désormais que cette date
              // n'en est plus : rien à masquer sur ce téléphone.
              return ENCORE_LA;
            },
            apres: () => relire(coupleId, moiId),
          }),

        creerProjet: (coupleId, moiId, saisie) =>
          ecrire(coupleId, moiId, () => creerProjetServeur(coupleId, saisie)),
        modifierProjet: (coupleId, moiId, projetId, saisie) =>
          ecrire(coupleId, moiId, () =>
            modifierProjetServeur(coupleId, projetId, saisie),
          ),
        supprimerProjet: (coupleId, moiId, projetId) =>
          retirer(coupleId, moiId, 'projets', projetId, 'Projet supprimé', () =>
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
          supprimerAvecRetour({
            id: jalonId,
            libelle: 'Étape supprimée',
            masquer: () => {
              const etapes = get().projets.find((p) => p.id === projetId)?.jalons;
              const { reste, remettre } = detacher(etapes ?? [], jalonId);
              const poser = (suite: (jalons: readonly Jalon[]) => Jalon[]) =>
                set((e) => ({
                  projets: e.projets.map((p) =>
                    p.id === projetId ? { ...p, jalons: suite(p.jalons) } : p,
                  ),
                }));
              poser(() => reste);
              return () => {
                if (get().cachePour === moiId) poser(remettre);
              };
            },
            operation: () => supprimerJalonServeur(coupleId, projetId, jalonId),
            apres: () => relire(coupleId, moiId),
          }),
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
          retirer(coupleId, moiId, 'initiatives', id, 'Sortie supprimée', () =>
            supprimerInitiativeServeur(coupleId, id),
          ),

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
