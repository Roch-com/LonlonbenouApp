/**
 * Pôle ③ — Finances partagées, côté serveur (§8.11).
 *
 * ## Ce que le serveur ne sait pas
 *
 * Ni combien le couple dépense, ni en quoi, ni qui paie. Le §8.11 exige un
 * chiffrement renforcé de ces données ; les enveloppes ne s'ouvrent donc que
 * sur les téléphones, et aucun total ne se calcule ici. Le serveur range et
 * achemine, comme pour le chat.
 *
 * ## Le module s'éteint
 *
 * Le cahier le veut « entièrement optionnelle et désactivable ». `actif` porte
 * cela, et éteindre n'efface rien : on retrouve son historique en rallumant.
 * Effacer sur simple bascule ferait d'un interrupteur une destruction, ce
 * qu'aucune interface ne prépare vraiment.
 *
 * ## Pourquoi aucun consentement réciproque
 *
 * Il n'y a rien à observer d'une personne : un budget commun appartient aux
 * deux, comme le calendrier ou l'album. Le brancher sur le mécanisme de
 * consentement laisserait croire qu'un partenaire peut se soustraire au regard
 * de l'autre sur des dépenses communes — ce qui n'aurait aucun sens.
 */

import { randomUUID } from 'node:crypto';
import {
  DEVISES,
  encoreSecret,
  estJourCivil,
  estScelleMessage,
  PERIODICITES,
  projetsVisiblesPar,
  type FactureScellee,
  type PartenaireId,
} from '@lonlonbenu/shared';
import type {
  BudgetProjetScelle,
  CoupleServeur,
  DepenseScellee,
  Depot,
  ReglagesFinancesServeur,
} from '../../domaine/depot.ts';

export type RefusFinances =
  | 'couple_introuvable'
  | 'non_membre'
  | 'couple_dissocie'
  | 'donnees_invalides'
  | 'contenu_non_scelle'
  | 'module_inactif'
  | 'introuvable';

export interface VueFinances {
  reglages: ReglagesFinancesServeur;
  /** Vide tant que le module n'est pas activé. */
  depenses: DepenseScellee[];
  /** Factures récurrentes (§8.11). Vides elles aussi si le module est éteint. */
  factures: FactureScellee[];
  /** Enveloppes de projet, scellées. */
  budgets: BudgetProjetScelle[];
}

export interface ServiceFinances {
  lire(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusFinances; vue?: VueFinances }>;
  definirReglages(
    coupleId: string,
    auteurId: PartenaireId,
    reglages: {
      actif?: boolean;
      devise?: string;
      reglesScellees?: string | null;
      /** Budget mensuel du foyer. `null` le retire. */
      budgetScelle?: string | null;
    },
  ): Promise<{
    ok: boolean;
    motif?: RefusFinances;
    reglages?: ReglagesFinancesServeur;
  }>;
  ajouterDepense(
    coupleId: string,
    auteurId: PartenaireId,
    jour: string,
    contenuScelle: string,
  ): Promise<{ ok: boolean; motif?: RefusFinances; depense?: DepenseScellee }>;
  modifierDepense(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
    jour: string,
    contenuScelle: string,
  ): Promise<{ ok: boolean; motif?: RefusFinances; depense?: DepenseScellee }>;
  supprimerDepense(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusFinances }>;
  ajouterFacture(
    coupleId: string,
    auteurId: PartenaireId,
    facture: {
      premiereEcheance: string;
      periodicite: string;
      contenuScelle: string;
    },
  ): Promise<{ ok: boolean; motif?: RefusFinances; facture?: FactureScellee }>;
  modifierFacture(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
    facture: {
      premiereEcheance: string;
      periodicite: string;
      contenuScelle: string;
    },
  ): Promise<{ ok: boolean; motif?: RefusFinances; facture?: FactureScellee }>;
  arreterFacture(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusFinances; facture?: FactureScellee }>;
  /** Un abonnement repris : la facture se remet à rappeler. */
  reprendreFacture(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusFinances; facture?: FactureScellee }>;
  supprimerFacture(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusFinances }>;
  definirBudget(
    coupleId: string,
    auteurId: PartenaireId,
    projetId: string,
    montantScelle: string,
  ): Promise<{
    ok: boolean;
    motif?: RefusFinances;
    budget?: BudgetProjetScelle;
    /** Enveloppe d'une surprise encore cachée : l'autre ne doit rien en savoir. */
    discret?: boolean;
  }>;
  supprimerBudget(
    coupleId: string,
    auteurId: PartenaireId,
    projetId: string,
  ): Promise<{ ok: boolean; motif?: RefusFinances; discret?: boolean }>;
}

const REGLAGES_INITIAUX: ReglagesFinancesServeur = {
  actif: false,
  devise: 'XOF',
  majLe: new Date(0).toISOString(),
};

async function autoriser(
  depot: Depot,
  coupleId: string,
  lecteurId: PartenaireId,
): Promise<{ couple: CoupleServeur } | { motif: RefusFinances }> {
  const enregistrement = await depot.couples.parId(coupleId);
  if (!enregistrement) return { motif: 'couple_introuvable' };
  if (enregistrement.dissocieLe) return { motif: 'couple_dissocie' };
  if (!enregistrement.couple.partenaires.some((p) => p.id === lecteurId)) {
    return { motif: 'non_membre' };
  }
  return { couple: enregistrement };
}

export function creerServiceFinances(depot: Depot): ServiceFinances {
  /** Écriture refusée tant que le module est éteint. */
  async function exigerActif(
    coupleId: string,
  ): Promise<ReglagesFinancesServeur | undefined> {
    const reglages = await depot.finances.reglages(coupleId);
    return reglages?.actif ? reglages : undefined;
  }

  /** Le motif de refus d'une facture, ou rien si elle tient. */
  function refusFacture(entree: {
    premiereEcheance: string;
    periodicite: string;
    contenuScelle: string;
  }): RefusFinances | undefined {
    if (
      !estJourCivil(entree.premiereEcheance) ||
      !PERIODICITES.some((p) => p.code === entree.periodicite)
    ) {
      return 'donnees_invalides';
    }
    return estScelleMessage(entree.contenuScelle)
      ? undefined
      : 'contenu_non_scelle';
  }

  /**
   * Le projet, si cette personne le voit. Une surprise que l'autre prépare
   * répond comme un projet qui n'existe pas.
   */
  async function projetVisible(
    coupleId: string,
    lecteurId: PartenaireId,
    projetId: string,
  ) {
    const projet = await depot.viePratique.projetParId(coupleId, projetId);
    return projet && projetsVisiblesPar([projet], lecteurId)[0];
  }

  return {
    async lire(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const reglages =
        (await depot.finances.reglages(coupleId)) ?? REGLAGES_INITIAUX;

      const budgets = async () => {
        // Une enveloppe porte l'identifiant de son projet : la laisser passer
        // apprendrait à l'autre qu'une surprise existe.
        const visibles = new Set(
          projetsVisiblesPar(
            await depot.viePratique.projets(coupleId),
            lecteurId,
          ).map((p) => p.id),
        );
        return (await depot.finances.budgets(coupleId)).filter((b) =>
          visibles.has(b.projetId),
        );
      };

      return {
        ok: true,
        vue: {
          reglages,
          // Éteint, le module ne rend rien — sans effacer pour autant.
          depenses: reglages.actif ? await depot.finances.depenses(coupleId) : [],
          factures: reglages.actif ? await depot.finances.factures(coupleId) : [],
          budgets: reglages.actif ? await budgets() : [],
        },
      };
    },

    async definirReglages(coupleId, auteurId, modifications) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const actuels =
        (await depot.finances.reglages(coupleId)) ?? REGLAGES_INITIAUX;

      if (
        modifications.devise !== undefined &&
        !DEVISES.some((d) => d.code === modifications.devise)
      ) {
        return { ok: false, motif: 'donnees_invalides' };
      }

      // Les parts se déduisent des revenus de chacun : au moins aussi sensible
      // que les dépenses, donc soumis à la même exigence de scellement.
      if (
        modifications.reglesScellees != null &&
        !estScelleMessage(modifications.reglesScellees)
      ) {
        return { ok: false, motif: 'contenu_non_scelle' };
      }
      if (
        modifications.budgetScelle != null &&
        !estScelleMessage(modifications.budgetScelle)
      ) {
        return { ok: false, motif: 'contenu_non_scelle' };
      }

      const reglages: ReglagesFinancesServeur = {
        actif: modifications.actif ?? actuels.actif,
        devise: modifications.devise ?? actuels.devise,
        reglesScellees:
          modifications.reglesScellees === null
            ? undefined
            : (modifications.reglesScellees ?? actuels.reglesScellees),
        budgetScelle:
          modifications.budgetScelle === null
            ? undefined
            : (modifications.budgetScelle ?? actuels.budgetScelle),
        majLe: new Date().toISOString(),
      };

      await depot.finances.definirReglages(coupleId, reglages);
      return { ok: true, reglages };
    },

    async ajouterDepense(coupleId, auteurId, jour, contenuScelle) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (!(await exigerActif(coupleId))) {
        return { ok: false, motif: 'module_inactif' };
      }

      if (!estJourCivil(jour)) {
        return { ok: false, motif: 'donnees_invalides' };
      }
      if (!estScelleMessage(contenuScelle)) {
        return { ok: false, motif: 'contenu_non_scelle' };
      }

      const depense: DepenseScellee = {
        id: randomUUID(),
        jour,
        contenuScelle,
        creePar: auteurId,
        creeLe: new Date().toISOString(),
      };

      await depot.finances.enregistrerDepense(coupleId, depense);
      return { ok: true, depense };
    },

    async modifierDepense(coupleId, auteurId, id, jour, contenuScelle) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (!(await exigerActif(coupleId))) {
        return { ok: false, motif: 'module_inactif' };
      }
      if (!estJourCivil(jour)) return { ok: false, motif: 'donnees_invalides' };
      if (!estScelleMessage(contenuScelle)) {
        return { ok: false, motif: 'contenu_non_scelle' };
      }

      const depense = await depot.finances.changerDepense(
        coupleId,
        id,
        (actuelle) => ({ ...actuelle, jour, contenuScelle }),
      );
      return depense ? { ok: true, depense } : { ok: false, motif: 'introuvable' };
    },

    async ajouterFacture(coupleId, auteurId, entree) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (!(await exigerActif(coupleId))) {
        return { ok: false, motif: 'module_inactif' };
      }

      const refus = refusFacture(entree);
      if (refus) return { ok: false, motif: refus };

      const facture: FactureScellee = {
        id: randomUUID(),
        premiereEcheance: entree.premiereEcheance,
        periodicite: entree.periodicite as FactureScellee['periodicite'],
        contenuScelle: entree.contenuScelle,
        creePar: auteurId,
        creeLe: new Date().toISOString(),
      };

      await depot.finances.enregistrerFacture(coupleId, facture);
      return { ok: true, facture };
    },

    async modifierFacture(coupleId, auteurId, id, entree) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (!(await exigerActif(coupleId))) {
        return { ok: false, motif: 'module_inactif' };
      }
      const refus = refusFacture(entree);
      if (refus) return { ok: false, motif: refus };

      // L'échéance entre dans la clé du rappel : la déplacer le réarme.
      const facture = await depot.finances.changerFacture(
        coupleId,
        id,
        (actuelle) => ({
          ...actuelle,
          premiereEcheance: entree.premiereEcheance,
          periodicite: entree.periodicite as FactureScellee['periodicite'],
          contenuScelle: entree.contenuScelle,
        }),
      );
      return facture ? { ok: true, facture } : { ok: false, motif: 'introuvable' };
    },

    /**
     * Arrête une facture sans l'effacer : un abonnement terminé reste dans
     * l'historique, et peut reprendre.
     */
    async arreterFacture(coupleId, auteurId, id) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const facture = await depot.finances.changerFacture(
        coupleId,
        id,
        (actuelle) => ({
          ...actuelle,
          arreteeLe: actuelle.arreteeLe ?? new Date().toISOString(),
        }),
      );
      return facture ? { ok: true, facture } : { ok: false, motif: 'introuvable' };
    },

    async reprendreFacture(coupleId, auteurId, id) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (!(await exigerActif(coupleId))) {
        return { ok: false, motif: 'module_inactif' };
      }

      const facture = await depot.finances.changerFacture(
        coupleId,
        id,
        ({ arreteeLe: _, ...active }) => active,
      );
      return facture ? { ok: true, facture } : { ok: false, motif: 'introuvable' };
    },

    async supprimerFacture(coupleId, auteurId, id) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const existait = await depot.finances.supprimerFacture(coupleId, id);
      return existait ? { ok: true } : { ok: false, motif: 'introuvable' };
    },

    async definirBudget(coupleId, auteurId, projetId, montantScelle) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };
      if (!(await exigerActif(coupleId))) {
        return { ok: false, motif: 'module_inactif' };
      }
      if (!estScelleMessage(montantScelle)) {
        return { ok: false, motif: 'contenu_non_scelle' };
      }
      const projet = await projetVisible(coupleId, auteurId, projetId);
      if (!projet) return { ok: false, motif: 'introuvable' };

      const budget: BudgetProjetScelle = {
        projetId,
        montantScelle,
        majLe: new Date().toISOString(),
      };
      await depot.finances.definirBudget(coupleId, budget);
      return { ok: true, budget, discret: encoreSecret(projet) };
    },

    async supprimerBudget(coupleId, auteurId, projetId) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const projet = await projetVisible(coupleId, auteurId, projetId);
      if (!projet) return { ok: false, motif: 'introuvable' };

      await depot.finances.supprimerBudget(coupleId, projetId);
      return { ok: true, discret: encoreSecret(projet) };
    },

    async supprimerDepense(coupleId, auteurId, id) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const existante = await depot.finances.depenseParId(coupleId, id);
      if (!existante) return { ok: false, motif: 'introuvable' };

      // Aucune vérification d'auteur : une dépense commune se corrige à deux.
      // Exiger d'être celui qui l'a saisie obligerait à réclamer une
      // rectification à son partenaire, ce qui est exactement la conversation
      // pénible que ce module doit éviter.
      await depot.finances.supprimerDepense(coupleId, id);
      return { ok: true };
    },
  };
}
