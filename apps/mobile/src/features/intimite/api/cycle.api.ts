/**
 * Accès serveur au cycle.
 *
 * La réponse a **deux formes**, décidées par le serveur selon qui demande : la
 * personne concernée reçoit son cycle, l'autre reçoit la projection de
 * `vuePartenaire`. Le client ne filtre rien — il ne reçoit rien à filtrer.
 */
import type {
  EtatCycle,
  Intensite,
  JourneeCycle,
  NiveauCycle,
  OuvertureCycle,
  Regles,
  Symptome,
  TypeSymptome,
  VuePartenaire,
} from '@lonlonbenu/shared';
import { appeler } from '@/lib/api/client';
import { jourLocal } from '@/lib/temps';

export interface VuePorteuse {
  role: 'porteuse';
  niveau: NiveauCycle;
  /** Durée annoncée par la personne concernée, si elle en a fixé une. */
  dureeDeclaree?: number;
  desirEnfant?: boolean;
  rappels?: boolean;
  /** Ce que l'autre voit en plus du niveau. Absent d'un ancien cache. */
  ouvertures?: OuvertureCycle[];
  regles: Regles[];
  symptomes: Symptome[];
  /** Absent d'un cache écrit par une version antérieure. */
  journees?: JourneeCycle[];
  etat?: EtatCycle;
}

export interface VueAutre {
  role: 'partenaire';
  vue: VuePartenaire;
}

export type VueCycleServeur = VuePorteuse | VueAutre;

export function lireCycle(coupleId: string): Promise<VueCycleServeur> {
  return appeler<VueCycleServeur>(`/couples/${coupleId}/cycle?jour=${jourLocal()}`);
}

export function definirDesirEnfantServeur(
  coupleId: string,
  actif: boolean,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/desir-enfant`, {
    methode: 'PUT',
    corps: { actif },
  });
}

export function definirRappelsServeur(
  coupleId: string,
  actif: boolean,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/rappels`, {
    methode: 'PUT',
    corps: { actif },
  });
}

/** Efface tout le carnet. Irréversible. */
export function arreterCycleServeur(coupleId: string): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle`, { methode: 'DELETE' });
}

export function noterJourneeServeur(
  coupleId: string,
  { date, ...journee }: JourneeCycle,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/journees/${date}`, {
    methode: 'PUT',
    corps: journee,
  });
}

export function modifierReglesServeur(
  coupleId: string,
  id: string,
  debutLe: string,
  finLe?: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/regles/${id}`, {
    methode: 'PUT',
    corps: { debutLe, finLe: finLe ?? null },
  });
}

export function declarerPorteuse(
  coupleId: string,
  porteuseId: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/porteuse`, {
    methode: 'PUT',
    corps: { porteuseId },
  });
}

export function definirNiveauServeur(
  coupleId: string,
  niveau: NiveauCycle,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/niveau`, {
    methode: 'PUT',
    corps: { niveau },
  });
}

/** Ouvre ou ferme une chose à l'autre, sans rien lui annoncer. */
export function definirOuvertureServeur(
  coupleId: string,
  ouverture: OuvertureCycle,
  actif: boolean,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/ouvertures/${ouverture}`, {
    methode: 'PUT',
    corps: { actif },
  });
}

/** `undefined` remet le calcul sur les cycles observés. */
export function definirDureeServeur(
  coupleId: string,
  duree: number | undefined,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/duree`, {
    methode: 'PUT',
    // `null` explicite : un champ absent serait une requête mal formée.
    corps: { duree: duree ?? null },
  });
}

export function enregistrerReglesServeur(
  coupleId: string,
  debutLe: string,
  finLe?: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/regles`, {
    methode: 'POST',
    corps: { debutLe, finLe },
  });
}

export function supprimerReglesServeur(
  coupleId: string,
  id: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/regles/${id}`, { methode: 'DELETE' });
}

export function noterSymptomeServeur(
  coupleId: string,
  date: string,
  type: TypeSymptome,
  intensite: Intensite,
  note?: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/symptomes`, {
    methode: 'POST',
    corps: { date, type, intensite, note },
  });
}

export function retirerSymptomeServeur(
  coupleId: string,
  id: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/cycle/symptomes/${id}`, {
    methode: 'DELETE',
  });
}
