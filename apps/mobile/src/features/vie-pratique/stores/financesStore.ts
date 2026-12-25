/**
 * Pôle ③ — Finances partagées. **Le serveur fait autorité, mais ne calcule rien.**
 *
 * Les montants sont scellés avec la clé du couple : le serveur ne sait ni
 * combien vous dépensez, ni en quoi, ni qui paie. Tous les totaux, l'équilibre
 * et les budgets se calculent donc ici, après ouverture des enveloppes.
 *
 * Le cache persisté ne détient que du scellé. Le clair n'existe qu'au rendu.
 */
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Crypto from 'expo-crypto';
import {
  LONGUEUR_NONCE,
  ouvrirMessage,
  payeurReel,
  scellerMessage,
  type ContenuDepense,
  type ContenuFacture,
  type Depense,
  type Facture,
  type Periodicite,
  type ReglesPartage,
} from '@lonlonbenu/shared';
import { stockage } from '@/lib/stockage';
import { detacher, sansMasques, supprimerAvecRetour } from '@/lib/suppression';
import { ErreurApi, messageLisible } from '@/lib/api/erreurs';
import { cleDeMessages } from '@/features/presence/services/clesMessages';
import { useChat } from '@/features/presence/stores/chatStore';
import { COUPLE_PILOTE } from '@/features/reglages/stores/sessionStore';
import { usePersonnes } from '../hooks/usePersonnes';
import {
  ajouterDepenseServeur,
  ajouterFactureServeur,
  basculerFactureServeur,
  definirBudgetServeur,
  definirReglagesServeur,
  lireFinances,
  modifierDepenseServeur,
  modifierFactureServeur,
  supprimerBudgetServeur,
  supprimerDepenseServeur,
  supprimerFactureServeur,
  type BudgetProjetScelleServeur,
  type DepenseScellee,
  type FactureScelleeServeur,
  type ReglagesFinancesServeur,
} from '../api/finances.api';

/** Ce que les premières dépenses portent en guise de payeur. */
const LOCAUX = [
  COUPLE_PILOTE.partenaires[0].id,
  COUPLE_PILOTE.partenaires[1].id,
] as const;

const MESSAGE_SANS_CLE =
  'Ouvrez la conversation une fois sur chacun de vos téléphones : vos clés de chiffrement s’y échangent, et elles protègent aussi vos comptes.';

async function cleDuCouple(): Promise<Uint8Array | undefined> {
  const clePubliqueAutre = useChat.getState().cles?.autre;
  if (!clePubliqueAutre) return undefined;
  return cleDeMessages(clePubliqueAutre);
}

interface EtatFinances {
  reglages: ReglagesFinancesServeur;
  scellees: DepenseScellee[];
  facturesScellees: FactureScelleeServeur[];
  budgetsScelles: BudgetProjetScelleServeur[];
  cachePour?: string;
  synchroniseeLe?: string;

  chargement: boolean;
  horsLigne: boolean;
  erreur?: string;

  charger: (coupleId: string, moiId: string) => Promise<void>;
  oublierErreur: () => void;
  basculerModule: (
    coupleId: string,
    moiId: string,
    actif: boolean,
  ) => Promise<boolean>;
  definirDevise: (
    coupleId: string,
    moiId: string,
    devise: string,
  ) => Promise<boolean>;
  definirRegles: (
    coupleId: string,
    moiId: string,
    regles: ReglesPartage,
  ) => Promise<boolean>;
  /** Budget mensuel du foyer. `undefined` le retire. */
  definirBudgetDuMois: (
    coupleId: string,
    moiId: string,
    montant: number | undefined,
  ) => Promise<boolean>;
  ajouter: (
    coupleId: string,
    moiId: string,
    jour: string,
    contenu: ContenuDepense,
  ) => Promise<boolean>;
  modifier: (
    coupleId: string,
    moiId: string,
    id: string,
    jour: string,
    contenu: ContenuDepense,
  ) => Promise<boolean>;
  supprimer: (coupleId: string, moiId: string, id: string) => boolean;
  ajouterFacture: (
    coupleId: string,
    moiId: string,
    premiereEcheance: string,
    periodicite: Periodicite,
    contenu: ContenuFacture,
  ) => Promise<boolean>;
  modifierFacture: (
    coupleId: string,
    moiId: string,
    id: string,
    premiereEcheance: string,
    periodicite: Periodicite,
    contenu: ContenuFacture,
  ) => Promise<boolean>;
  basculerFacture: (
    coupleId: string,
    moiId: string,
    id: string,
    action: 'arreter' | 'reprendre',
  ) => Promise<boolean>;
  supprimerFacture: (coupleId: string, moiId: string, id: string) => boolean;
  definirBudget: (
    coupleId: string,
    moiId: string,
    projetId: string,
    montant: number,
  ) => Promise<boolean>;
  supprimerBudget: (
    coupleId: string,
    moiId: string,
    projetId: string,
  ) => Promise<boolean>;
  vider: () => void;
}

const REGLAGES_INITIAUX: ReglagesFinancesServeur = {
  actif: false,
  devise: 'XOF',
  majLe: new Date(0).toISOString(),
};

export const useFinances = create<EtatFinances>()(
  persist(
    (set, get) => {
      const relire = async (coupleId: string, moiId: string) => {
        const vue = await lireFinances(coupleId);
        set({
          reglages: vue.reglages,
          scellees: sansMasques(vue.depenses),
          facturesScellees: sansMasques(vue.factures),
          budgetsScelles: vue.budgets,
          cachePour: moiId,
          synchroniseeLe: new Date().toISOString(),
          horsLigne: false,
          erreur: undefined,
        });
      };

      /** Écriture puis relecture : l'affiché vient toujours du serveur. */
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
        ou: 'scellees' | 'facturesScellees',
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

      /** Scelle, puis envoie. Rien ne part tant que la clé du couple manque. */
      const ecrireScelle = async (
        coupleId: string,
        moiId: string,
        contenu: unknown,
        envoyer: (scelle: string) => Promise<unknown>,
      ) => {
        const cle = await cleDuCouple();
        if (!cle) {
          set({ erreur: MESSAGE_SANS_CLE });
          return false;
        }
        const nonce = Crypto.getRandomBytes(LONGUEUR_NONCE);
        const scelle = scellerMessage(cle, nonce, JSON.stringify(contenu));
        return ecrire(coupleId, moiId, () => envoyer(scelle));
      };

      return {
        reglages: REGLAGES_INITIAUX,
        scellees: [],
        facturesScellees: [],
        budgetsScelles: [],
        chargement: false,
        horsLigne: false,

        oublierErreur: () => set({ erreur: undefined }),

        async charger(coupleId, moiId) {
          if (get().cachePour && get().cachePour !== moiId) {
            // Tout le cache part, pas les seules dépenses : factures et
            // enveloppes appartiennent au même compte.
            set({
              reglages: REGLAGES_INITIAUX,
              scellees: [],
              facturesScellees: [],
              budgetsScelles: [],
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
                scellees: [],
                facturesScellees: [],
                budgetsScelles: [],
              });
            }
          } finally {
            set({ chargement: false });
          }
        },

        basculerModule: (coupleId, moiId, actif) =>
          ecrire(coupleId, moiId, () =>
            definirReglagesServeur(coupleId, { actif }),
          ),

        definirDevise: (coupleId, moiId, devise) =>
          ecrire(coupleId, moiId, () =>
            definirReglagesServeur(coupleId, { devise }),
          ),

        definirRegles: (coupleId, moiId, regles) =>
          ecrireScelle(coupleId, moiId, regles, (reglesScellees) =>
            definirReglagesServeur(coupleId, { reglesScellees }),
          ),

        definirBudgetDuMois: (coupleId, moiId, montant) =>
          montant === undefined
            ? ecrire(coupleId, moiId, () =>
                definirReglagesServeur(coupleId, { budgetScelle: null }),
              )
            : ecrireScelle(coupleId, moiId, { montant }, (budgetScelle) =>
                definirReglagesServeur(coupleId, { budgetScelle }),
              ),

        ajouter: (coupleId, moiId, jour, contenu) =>
          ecrireScelle(coupleId, moiId, contenu, (scelle) =>
            ajouterDepenseServeur(coupleId, jour, scelle),
          ),

        modifier: (coupleId, moiId, id, jour, contenu) =>
          ecrireScelle(coupleId, moiId, contenu, (scelle) =>
            modifierDepenseServeur(coupleId, id, jour, scelle),
          ),

        supprimer: (coupleId, moiId, id) =>
          retirer(coupleId, moiId, 'scellees', id, 'Dépense supprimée', () =>
            supprimerDepenseServeur(coupleId, id),
          ),

        ajouterFacture: (coupleId, moiId, premiereEcheance, periodicite, contenu) =>
          ecrireScelle(coupleId, moiId, contenu, (scelle) =>
            ajouterFactureServeur(coupleId, premiereEcheance, periodicite, scelle),
          ),

        modifierFacture: (
          coupleId,
          moiId,
          id,
          premiereEcheance,
          periodicite,
          contenu,
        ) =>
          ecrireScelle(coupleId, moiId, contenu, (scelle) =>
            modifierFactureServeur(
              coupleId,
              id,
              premiereEcheance,
              periodicite,
              scelle,
            ),
          ),

        basculerFacture: (coupleId, moiId, id, action) =>
          ecrire(coupleId, moiId, () =>
            basculerFactureServeur(coupleId, id, action),
          ),

        supprimerFacture: (coupleId, moiId, id) =>
          retirer(
            coupleId,
            moiId,
            'facturesScellees',
            id,
            'Facture supprimée',
            () => supprimerFactureServeur(coupleId, id),
          ),

        // Un nombre seul se scelle mal à relire : on garde un objet, comme pour
        // les dépenses, pour pouvoir l'étendre sans migration.
        definirBudget: (coupleId, moiId, projetId, montant) =>
          ecrireScelle(coupleId, moiId, { montant }, (scelle) =>
            definirBudgetServeur(coupleId, projetId, scelle),
          ),

        supprimerBudget: (coupleId, moiId, projetId) =>
          effacer(coupleId, moiId, () =>
            supprimerBudgetServeur(coupleId, projetId),
          ),

        vider: () =>
          set({
            reglages: REGLAGES_INITIAUX,
            scellees: [],
            facturesScellees: [],
            budgetsScelles: [],
            cachePour: undefined,
            synchroniseeLe: undefined,
            horsLigne: false,
            erreur: undefined,
          }),
      };
    },
    {
      name: 'lonlonbenu.finances',
      storage: stockage,
      partialize: (e) => ({
        reglages: e.reglages,
        scellees: e.scellees,
        facturesScellees: e.facturesScellees,
        budgetsScelles: e.budgetsScelles,
        cachePour: e.cachePour,
        synchroniseeLe: e.synchroniseeLe,
      }),
    },
  ),
);

/** Dérive la clé du couple une fois, puis la garde en mémoire. */
function useCleDuCouple(): Uint8Array | undefined {
  const clePubliqueAutre = useChat((e) => e.cles?.autre);
  const [cle, setCle] = useState<Uint8Array>();

  useEffect(() => {
    let annule = false;
    if (!clePubliqueAutre) {
      setCle(undefined);
      return;
    }
    void cleDeMessages(clePubliqueAutre).then((derivee) => {
      if (!annule) setCle(derivee);
    });
    return () => {
      annule = true;
    };
  }, [clePubliqueAutre]);

  return cle;
}

/**
 * Dépenses ouvertes, prêtes à calculer.
 *
 * Celles qu'on ne sait plus ouvrir sont écartées : une dépense illisible
 * fausserait tous les totaux, et un solde faux vaut moins que pas de solde.
 */
export function useDepensesLisibles(): Depense[] {
  const scellees = useFinances((e) => e.scellees);
  const cle = useCleDuCouple();
  const { tous } = usePersonnes();

  return useMemo(() => {
    if (!cle) return [];
    const duo = tous.map((p) => p.id);
    return scellees
      .map(({ contenuScelle, ...reste }) => {
        try {
          const contenu = JSON.parse(
            ouvrirMessage(cle, contenuScelle),
          ) as ContenuDepense;
          return {
            ...reste,
            ...contenu,
            payePar: payeurReel(
              { payePar: contenu.payePar, creePar: reste.creePar },
              duo,
              LOCAUX,
            ),
          };
        } catch {
          return undefined;
        }
      })
      .filter((d): d is Depense => !!d);
  }, [scellees, cle, tous]);
}

/** Budget mensuel du foyer, ou rien s'il n'est pas fixé ou illisible. */
export function useBudgetDuMois(): number | undefined {
  const scelle = useFinances((e) => e.reglages.budgetScelle);
  const cle = useCleDuCouple();

  return useMemo(() => {
    if (!cle || !scelle) return undefined;
    try {
      const { montant } = JSON.parse(ouvrirMessage(cle, scelle)) as {
        montant: number;
      };
      return Number.isFinite(montant) ? montant : undefined;
    } catch {
      return undefined;
    }
  }, [scelle, cle]);
}

/** Règles de partage ouvertes. Le partage égal à défaut. */
export function useReglesPartage(): ReglesPartage {
  const scellees = useFinances((e) => e.reglages.reglesScellees);
  const cle = useCleDuCouple();

  return useMemo(() => {
    if (!cle || !scellees) return { mode: 'egal' };
    try {
      return JSON.parse(ouvrirMessage(cle, scellees)) as ReglesPartage;
    } catch {
      // Règles illisibles : on retombe sur le partage égal plutôt que de
      // calculer un solde avec des parts inventées.
      return { mode: 'egal' };
    }
  }, [scellees, cle]);
}

/**
 * Factures ouvertes, prêtes à afficher.
 *
 * Comme pour les dépenses, celles qu'on ne sait plus ouvrir sont écartées :
 * une facture sans montant lisible n'aide à rien et fausserait un total.
 */
export function useFacturesLisibles(): Facture[] {
  const scellees = useFinances((e) => e.facturesScellees);
  const cle = useCleDuCouple();

  return useMemo(() => {
    if (!cle) return [];
    return scellees
      .map(({ contenuScelle, ...reste }) => {
        try {
          return {
            ...reste,
            contenu: JSON.parse(
              ouvrirMessage(cle, contenuScelle),
            ) as ContenuFacture,
          };
        } catch {
          return undefined;
        }
      })
      .filter((f): f is Facture => !!f);
  }, [scellees, cle]);
}

/**
 * Enveloppes de projet ouvertes, indexées par projet.
 *
 * Une `Map` plutôt qu'une liste : l'écran d'un projet cherche la sienne, il ne
 * parcourt pas les autres.
 */
export function useBudgetsLisibles(): Map<string, number> {
  const scelles = useFinances((e) => e.budgetsScelles);
  const cle = useCleDuCouple();

  return useMemo(() => {
    const budgets = new Map<string, number>();
    if (!cle) return budgets;

    for (const { projetId, montantScelle } of scelles) {
      try {
        const { montant } = JSON.parse(ouvrirMessage(cle, montantScelle)) as {
          montant: number;
        };
        if (Number.isFinite(montant)) budgets.set(projetId, montant);
      } catch {
        // Enveloppe illisible : pas de budget plutôt qu'un budget inventé.
      }
    }
    return budgets;
  }, [scelles, cle]);
}
