/**
 * Exigence 1 — rejeu serveur du filtrage `axeVisiblePar`.
 *
 * Le mobile filtrait déjà, mais un filtrage client ne protège de rien : il
 * suppose que le serveur a envoyé la contribution de l'autre, donc qu'elle a
 * transité. Ici, **elle ne quitte jamais la base** tant que le miroir n'est pas
 * complet.
 *
 * Trois contrôles s'enchaînent, dans cet ordre :
 *   1. le lecteur appartient au couple, et le couple n'est pas dissocié ;
 *   2. le module `croissance` est consenti par les deux ;
 *   3. `axeVisiblePar` — la même fonction que celle du mobile, pas une copie.
 */

import { randomUUID } from 'node:crypto';
import {
  axeVisiblePar,
  deposerContribution,
  estPartageActif,
  IMPORTANCES,
  peutOuvrirUnAxe,
  peutRetirerSaPart,
  peutSupprimerSeul,
  THEMES_AXE,
  type AxeCroissance,
  type AxeVisible,
  type NiveauImportance,
  type PartenaireId,
  type ThemeAxe,
} from '@lonlonbenu/shared';
import type { CoupleServeur, Depot } from '../../domaine/depot.ts';
import { prevenirLAutre, type Expediteur } from '../notifications/expedition.ts';

export type RefusAcces =
  | 'couple_introuvable'
  | 'non_membre'
  | 'couple_dissocie'
  | 'partage_inactif'
  | 'axe_introuvable'
  /** La limite d'axes ouverts simultanément est atteinte (§8.5). */
  | 'trop_daxes_ouverts'
  /** On ne reconnaît pas son propre progrès. */
  | 'progres_a_soi_meme'
  | 'donnees_invalides'
  /** Une part vide ouvrirait celle de l'autre sans rien livrer de soi. */
  | 'part_vide'
  /** L'importance dit ce que le sujet pèse pour qui l'a ouvert. */
  | 'pas_lauteur'
  /** Les deux parts sont lues : on corrige la sienne, on ne la retire plus. */
  | 'miroir_ouvert';

export interface CorrectionAxe {
  theme?: ThemeAxe;
  titre?: string;
  importance?: NiveauImportance;
}

export interface ResultatLecture {
  ok: boolean;
  motif?: RefusAcces;
  axes?: AxeVisible[];
}

export interface ServiceAxes {
  lister(coupleId: string, lecteurId: PartenaireId): Promise<ResultatLecture>;
  ouvrir(
    coupleId: string,
    auteurId: PartenaireId,
    theme: ThemeAxe,
    titre: string,
    importance?: NiveauImportance,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
  reconnaitreProgres(
    coupleId: string,
    auteurId: PartenaireId,
    axeId: string,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
  contribuer(
    coupleId: string,
    auteurId: PartenaireId,
    axeId: string,
    ressenti: string,
    besoin: string,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
  cloturer(
    coupleId: string,
    auteurId: PartenaireId,
    axeId: string,
    cloture: boolean,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
  /** Titre et thème par les deux ; l'importance par qui a ouvert l'axe. */
  modifier(
    coupleId: string,
    auteurId: PartenaireId,
    axeId: string,
    correction: CorrectionAxe,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
  /** Sa propre part, tant que personne ne l'a lue. */
  retirerSaPart(
    coupleId: string,
    auteurId: PartenaireId,
    axeId: string,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
  /**
   * Supprime, ou propose de supprimer. Un `axe` dans la réponse signifie qu'il
   * est toujours là et attend l'accord de l'autre.
   */
  supprimer(
    coupleId: string,
    auteurId: PartenaireId,
    axeId: string,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
  /** Renonce à la proposition, ou la décline. Le même geste pour les deux. */
  garder(
    coupleId: string,
    auteurId: PartenaireId,
    axeId: string,
  ): Promise<{ ok: boolean; motif?: RefusAcces; axe?: AxeVisible }>;
}

/** Contrôle d'accès commun à toutes les opérations sur les axes. */
async function autoriser(
  depot: Depot,
  coupleId: string,
  lecteurId: PartenaireId,
): Promise<{ couple: CoupleServeur } | { motif: RefusAcces }> {
  const enregistrement = await depot.couples.parId(coupleId);
  if (!enregistrement) return { motif: 'couple_introuvable' };
  if (enregistrement.dissocieLe) return { motif: 'couple_dissocie' };

  if (!enregistrement.couple.partenaires.some((p) => p.id === lecteurId)) {
    return { motif: 'non_membre' };
  }

  const partage = enregistrement.partages['croissance'];
  if (!partage || !estPartageActif(partage)) return { motif: 'partage_inactif' };

  return { couple: enregistrement };
}

export function creerServiceAxes(
  depot: Depot,
  expediteur?: Expediteur,
): ServiceAxes {
  return {
    async lister(coupleId, lecteurId) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axes = await depot.axes.parCouple(coupleId);
      // Le filtrage a lieu ici, avant sérialisation : la contribution de
      // l'autre ne franchit pas la frontière du serveur.
      return { ok: true, axes: axes.map((axe) => axeVisiblePar(axe, lecteurId)) };
    },

    async ouvrir(coupleId, auteurId, theme, titre, importance) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const propre = titre.trim();
      if (!propre) return { ok: false, motif: 'axe_introuvable' };

      // §8.5 : « limite du nombre de cartes actives simultanément pour éviter
      // l'effet liste de griefs ». La règle est vérifiée ici et pas seulement
      // à l'écran : c'est un garde-fou, pas un confort d'affichage.
      if (!peutOuvrirUnAxe(await depot.axes.parCouple(coupleId))) {
        return { ok: false, motif: 'trop_daxes_ouverts' };
      }

      const axe: AxeCroissance = {
        id: randomUUID(),
        theme,
        titre: propre,
        ouvertPar: auteurId,
        ouvertLe: new Date().toISOString(),
        contributions: [],
        ...(importance ? { importance } : {}),
      };
      await depot.axes.enregistrer(coupleId, axe);

      return { ok: true, axe: axeVisiblePar(axe, auteurId) };
    },

    async contribuer(coupleId, auteurId, axeId, ressenti, besoin) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axe = await depot.axes.parId(coupleId, axeId);
      if (!axe) return { ok: false, motif: 'axe_introuvable' };
      if (!ressenti.trim() && !besoin.trim()) {
        return { ok: false, motif: 'part_vide' };
      }

      // `deposerContribution` refuse un troisième contributeur et remplace la
      // contribution existante au lieu de l'empiler.
      const premiere = !axe.contributions.some((c) => c.partenaireId === auteurId);
      const misAJour = deposerContribution(axe, auteurId, ressenti, besoin);
      await depot.axes.enregistrer(coupleId, misAJour);
      if (premiere) {
        await prevenirLAutre(expediteur, acces.couple, auteurId, 'croissance');
      }

      return { ok: true, axe: axeVisiblePar(misAJour, auteurId) };
    },

    /**
     * Reconnaître un progrès (§8.5).
     *
     * « L'autre ne peut que reconnaître un progrès » : on reconnaît donc celui
     * de l'autre, jamais le sien. Se décerner soi-même un progrès viderait le
     * geste de tout son sens — sa valeur tient entièrement à ce qu'il vient
     * d'en face.
     *
     * Le geste ne se reprend pas : il n'y a pas de « retirer ma
     * reconnaissance ». Un progrès reconnu puis retiré blesserait plus que
     * l'absence de reconnaissance.
     */
    async reconnaitreProgres(coupleId, auteurId, axeId) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axe = await depot.axes.parId(coupleId, axeId);
      if (!axe) return { ok: false, motif: 'axe_introuvable' };
      if (axe.ouvertPar === auteurId) {
        return { ok: false, motif: 'progres_a_soi_meme' };
      }

      const deja = (axe.reconnaissances ?? []).some(
        (r) => r.partenaireId === auteurId,
      );
      if (deja) return { ok: true, axe: axeVisiblePar(axe, auteurId) };

      const misAJour: AxeCroissance = {
        ...axe,
        reconnaissances: [
          ...(axe.reconnaissances ?? []),
          { partenaireId: auteurId, le: new Date().toISOString() },
        ],
      };
      await depot.axes.enregistrer(coupleId, misAJour);

      return { ok: true, axe: axeVisiblePar(misAJour, auteurId) };
    },

    async cloturer(coupleId, auteurId, axeId, cloture) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axe = await depot.axes.parId(coupleId, axeId);
      if (!axe) return { ok: false, motif: 'axe_introuvable' };

      // Clôturer et rouvrir sont ouverts aux deux : un axe appartient au
      // couple, pas à celui qui l'a posé.
      const { clotureLe: _, ...sansCloture } = axe;
      const misAJour: AxeCroissance = cloture
        ? { ...axe, clotureLe: new Date().toISOString() }
        : sansCloture;

      await depot.axes.enregistrer(coupleId, misAJour);
      return { ok: true, axe: axeVisiblePar(misAJour, auteurId) };
    },

    async modifier(coupleId, auteurId, axeId, { theme, titre, importance }) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axe = await depot.axes.parId(coupleId, axeId);
      if (!axe) return { ok: false, motif: 'axe_introuvable' };

      const propre = titre?.trim();
      if (
        propre === '' ||
        (theme && !THEMES_AXE.some((t) => t.code === theme)) ||
        (importance && !IMPORTANCES.some((i) => i.code === importance))
      ) {
        return { ok: false, motif: 'donnees_invalides' };
      }
      if (
        importance &&
        importance !== axe.importance &&
        axe.ouvertPar !== auteurId
      ) {
        return { ok: false, motif: 'pas_lauteur' };
      }

      const misAJour: AxeCroissance = {
        ...axe,
        ...(propre ? { titre: propre } : {}),
        ...(theme ? { theme } : {}),
        ...(importance ? { importance } : {}),
      };
      await depot.axes.enregistrer(coupleId, misAJour);
      return { ok: true, axe: axeVisiblePar(misAJour, auteurId) };
    },

    async retirerSaPart(coupleId, auteurId, axeId) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axe = await depot.axes.parId(coupleId, axeId);
      if (!axe) return { ok: false, motif: 'axe_introuvable' };

      if (axe.contributions.some((c) => c.partenaireId === auteurId)) {
        // Le dépôt vérifie une seconde fois, au moment d'effacer : l'autre a pu
        // écrire entre les deux.
        const retiree =
          peutRetirerSaPart(axe, auteurId) &&
          (await depot.axes.retirerContribution(coupleId, axeId, auteurId));
        if (!retiree) return { ok: false, motif: 'miroir_ouvert' };
      }

      const reste = await depot.axes.parId(coupleId, axeId);
      if (!reste) return { ok: false, motif: 'axe_introuvable' };
      return { ok: true, axe: axeVisiblePar(reste, auteurId) };
    },

    /**
     * Seul tant que l'autre n'y a rien laissé, à deux ensuite.
     *
     * Aucune notification : la proposition attend dans l'axe. Pousser « on veut
     * effacer ce que vous avez écrit » sur un écran verrouillé serait brutal.
     */
    async supprimer(coupleId, auteurId, axeId) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axe = await depot.axes.parId(coupleId, axeId);
      if (!axe) return { ok: false, motif: 'axe_introuvable' };

      const lautreAContribue = axe.contributions.some(
        (c) => c.partenaireId !== auteurId,
      );
      const accorde = !!axe.suppression && axe.suppression.par !== auteurId;
      if (accorde || peutSupprimerSeul(axe, lautreAContribue, auteurId)) {
        await depot.axes.supprimer(coupleId, axeId);
        return { ok: true };
      }

      const propose: AxeCroissance = {
        ...axe,
        suppression: axe.suppression ?? {
          par: auteurId,
          le: new Date().toISOString(),
        },
      };
      await depot.axes.enregistrer(coupleId, propose);
      return { ok: true, axe: axeVisiblePar(propose, auteurId) };
    },

    async garder(coupleId, auteurId, axeId) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const axe = await depot.axes.parId(coupleId, axeId);
      if (!axe) return { ok: false, motif: 'axe_introuvable' };

      const { suppression: _, ...garde } = axe;
      await depot.axes.enregistrer(coupleId, garde);
      return { ok: true, axe: axeVisiblePar(garde, auteurId) };
    },
  };
}
