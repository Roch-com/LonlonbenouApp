/**
 * Pôle ④ — Calcul des phases du cycle (P0).
 *
 * Tout part de ce que la personne a saisi elle-même : des dates de règles. Rien
 * n'est déduit d'un capteur, d'un agenda ou d'une humeur — la synchronisation
 * santé est P1, et le module ne lit jamais les données des autres pôles.
 *
 * **Ce que ce calcul est** : une moyenne des cycles observés, projetée sur les
 * jours à venir, avec une phase lutéale supposée constante à 14 jours.
 * **Ce qu'il n'est pas** : une mesure. Il ne détecte pas l'ovulation, il
 * l'estime. Le champ `fiable` existe pour que l'interface puisse le dire au
 * lieu d'afficher une certitude qu'on n'a pas.
 */

import { ajouterJours, joursEntre } from '../temps/jours';
import type { CodePhase, JourneeCycle, Regles } from '../types/cycle';

export const DUREE_CYCLE_DEFAUT = 28;
export const DUREE_REGLES_DEFAUT = 5;

/**
 * Bornes acceptées. Volontairement plus larges que le « 21 à 35 jours » des
 * manuels : s'y tenir effaçait en silence les cycles irréguliers — ceux pour
 * qui ce module est le plus utile — et leur annonçait 28 jours à la place.
 */
export const DUREE_CYCLE_MIN = 18;
export const DUREE_CYCLE_MAX = 60;
const DUREE_REGLES_MIN = 1;
export const DUREE_REGLES_MAX = 15;

/**
 * Au-delà de cette longueur, un intervalle est comparé aux autres : deux fois
 * la durée habituelle ressemble à des règles qu'on a oublié de saisir, pas à
 * un cycle.
 */
const DUREE_A_VERIFIER = 40;
const FACTEUR_OUBLI = 1.75;

/** Écart entre cycles à partir duquel une date unique n'a plus de sens. */
const ECART_IRREGULIER = 8;

/** Marge affichée tant qu'il n'y a pas deux cycles à comparer. */
const MARGE_SANS_HISTORIQUE = 3;

/** Durée supposée de la phase lutéale, la plus stable d'un cycle à l'autre. */
const PHASE_LUTEALE_JOURS = 14;

/** En dessous, on annonce une estimation, pas une prévision. */
const CYCLES_POUR_FIABILITE = 2;

export interface Estimations {
  dureeCycle: number;
  dureeRegles: number;
  /** Nombre d'intervalles complets entre deux règles observées. */
  cyclesObserves: number;
  /** Faux tant qu'il n'y a pas assez d'historique pour parler de prévision. */
  fiable: boolean;
  /** Vrai quand `dureeCycle` vient de la personne et non des observations. */
  dureeAnnoncee: boolean;
  /** Cycle le plus court et le plus long attendus. Encadrent `dureeCycle`. */
  dureeMin: number;
  dureeMax: number;
  /** Vrai quand les cycles observés varient trop pour annoncer un seul jour. */
  irregulier: boolean;
  /** Jour du cycle en cours où un test situe l'ovulation. Ne vaut que pour lui. */
  ovulationAu?: number;
}

function mediane(valeurs: readonly number[]): number {
  const triees = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(triees.length / 2);
  return triees.length % 2
    ? triees[milieu]!
    : (triees[milieu - 1]! + triees[milieu]!) / 2;
}

/**
 * Écarte les intervalles qui trahissent une saisie oubliée. Sans autre cycle
 * pour comparer, un intervalle long est gardé : c'est peut-être bien le sien.
 */
function sansOublis(intervalles: readonly number[]): number[] {
  return intervalles.filter((ecart, i) => {
    if (ecart <= DUREE_A_VERIFIER) return true;
    const autres = intervalles.filter((_, j) => j !== i);
    return autres.length === 0 || ecart < mediane(autres) * FACTEUR_OUBLI;
  });
}

function borner(valeur: number, min: number, max: number): number {
  return Math.min(Math.max(valeur, min), max);
}

function moyenne(valeurs: readonly number[]): number | undefined {
  if (valeurs.length === 0) return undefined;
  return valeurs.reduce((somme, v) => somme + v, 0) / valeurs.length;
}

/** Les règles, de la plus récente à la plus ancienne. */
export function reglesTriees(regles: readonly Regles[]): Regles[] {
  return [...regles].sort((a, b) => b.debutLe.localeCompare(a.debutLe));
}

/**
 * @param dureeDeclaree Durée annoncée par la personne concernée, si elle en a
 * donné une. Elle **prime** sur la moyenne observée : l'app n'a pas à
 * contredire quelqu'un sur son propre cycle, et avec une seule date saisie il
 * n'y a de toute façon aucun intervalle à moyenner.
 */
export function estimer(
  regles: readonly Regles[],
  dureeDeclaree?: number,
): Estimations {
  const triees = reglesTriees(regles);

  // Intervalles entre deux débuts successifs, sur les six derniers cycles :
  // au-delà, un cycle d'il y a deux ans ne dit plus grand-chose d'aujourd'hui.
  const bruts: number[] = [];
  for (let i = 0; i + 1 < triees.length && bruts.length < 6; i++) {
    const ecart = joursEntre(triees[i + 1]!.debutLe, triees[i]!.debutLe);
    if (ecart >= DUREE_CYCLE_MIN && ecart <= DUREE_CYCLE_MAX) {
      bruts.push(ecart);
    }
  }
  const intervalles = sansOublis(bruts);

  const durees = triees
    .filter((r) => r.finLe)
    .map((r) => joursEntre(r.debutLe, r.finLe!) + 1)
    .filter((d) => d >= DUREE_REGLES_MIN && d <= DUREE_REGLES_MAX);

  const annoncee =
    dureeDeclaree !== undefined && Number.isFinite(dureeDeclaree)
      ? borner(Math.round(dureeDeclaree), DUREE_CYCLE_MIN, DUREE_CYCLE_MAX)
      : undefined;

  const dureeCycle = borner(
    annoncee ?? Math.round(moyenne(intervalles) ?? DUREE_CYCLE_DEFAUT),
    DUREE_CYCLE_MIN,
    DUREE_CYCLE_MAX,
  );
  const comparable = intervalles.length >= CYCLES_POUR_FIABILITE;
  const marge = comparable ? 1 : MARGE_SANS_HISTORIQUE;
  const dureeRegles = Math.round(moyenne(durees) ?? DUREE_REGLES_DEFAUT);

  return {
    dureeCycle,
    dureeRegles: borner(dureeRegles, DUREE_REGLES_MIN, DUREE_REGLES_MAX),
    cyclesObserves: intervalles.length,
    // Une durée annoncée vaut appui : on cesse d'afficher « repère indicatif »
    // à quelqu'un qui vient précisément de nous dire son cycle.
    fiable: annoncee !== undefined || comparable,
    dureeAnnoncee: annoncee !== undefined,
    dureeMin: Math.min(dureeCycle - marge, ...intervalles),
    dureeMax: Math.max(dureeCycle + marge, ...intervalles),
    irregulier:
      comparable &&
      Math.max(...intervalles) - Math.min(...intervalles) >= ECART_IRREGULIER,
  };
}

/** Jour d'ovulation estimé, compté depuis le premier jour des règles. */
export function jourOvulation(estimations: Estimations): number {
  return (
    estimations.ovulationAu ??
    Math.max(1, estimations.dureeCycle - PHASE_LUTEALE_JOURS)
  );
}

/**
 * Phase d'un jour donné du cycle (1 = premier jour des règles).
 *
 * L'ordre des tests est une précédence, pas un découpage en intervalles : sur
 * un cycle court, des plages calculées séparément se chevaucheraient ou
 * laisseraient des trous. Ici, tout jour reçoit exactement une phase.
 */
export function phasePourJour(jour: number, estimations: Estimations): CodePhase {
  const { dureeCycle, dureeRegles } = estimations;
  const ovulation = jourOvulation(estimations);

  if (jour <= dureeRegles) return 'menstruelle';
  if (jour > dureeCycle - 4) return 'spm';
  if (Math.abs(jour - ovulation) <= 1) return 'ovulatoire';
  if (jour < ovulation) return 'folliculaire';
  return 'luteale';
}

export interface EtatCycle {
  /** 1 = premier jour des dernières règles saisies. */
  jourDuCycle: number;
  phase: CodePhase;
  estimations: Estimations;
  debutDernieresRegles: string;
  /** Prévision, `YYYY-MM-DD`. */
  prochainesReglesLe: string;
  /** Fourchette autour de cette prévision : c'est elle qu'on affiche. */
  prochainesReglesEntre: { debut: string; fin: string };
  joursAvantProchaines: number;
  /** Jour d'ovulation estimé, `YYYY-MM-DD`. */
  ovulationLe: string;
  /** Vrai quand un test positif saisi a servi de repère, et non le calcul seul. */
  ovulationParTest: boolean;
  /**
   * Vrai quand le cycle en cours dépasse nettement la durée estimée. On le
   * signale sans rien en conclure : un retard a mille causes.
   */
  cycleInhabituellementLong: boolean;
}

/**
 * État courant. `undefined` tant qu'aucune date de règles n'a été saisie :
 * sans donnée, on n'invente rien.
 */
export function etatDuCycle(
  regles: readonly Regles[],
  maintenant: string = new Date().toISOString(),
  dureeDeclaree?: number,
  journees: readonly JourneeCycle[] = [],
): EtatCycle | undefined {
  // Une date future n'a pas encore eu lieu : on s'appuie sur la dernière qui
  // compte, au lieu de tout faire disparaître.
  const passees = reglesTriees(regles).filter(
    (r) => joursEntre(r.debutLe, maintenant) >= 0,
  );
  const dernieres = passees[0];
  if (!dernieres) return undefined;

  const moyennes = estimer(passees, dureeDeclaree);
  // Pour le cycle en cours, la durée réelle des règles l'emporte sur la moyenne.
  const parTest = ovulationParTest(dernieres.debutLe, journees, maintenant);
  const estimations: Estimations = {
    ...moyennes,
    ...(dernieres.finLe
      ? {
          dureeRegles: borner(
            joursEntre(dernieres.debutLe, dernieres.finLe) + 1,
            DUREE_REGLES_MIN,
            DUREE_REGLES_MAX,
          ),
        }
      : {}),
    ...(parTest ? { ovulationAu: joursEntre(dernieres.debutLe, parTest) + 1 } : {}),
  };

  const jourDuCycle = joursEntre(dernieres.debutLe, maintenant) + 1;
  const prochainesReglesLe = ajouterJours(
    dernieres.debutLe,
    estimations.dureeCycle,
  );
  const joursAvantProchaines = joursEntre(
    maintenant.slice(0, 10),
    prochainesReglesLe,
  );

  return {
    jourDuCycle,
    // Au-delà de la durée estimée, on reste sur la dernière phase connue
    // plutôt que de faire repartir un cycle qui n'a pas commencé.
    phase: phasePourJour(
      Math.min(jourDuCycle, estimations.dureeCycle),
      estimations,
    ),
    estimations,
    debutDernieresRegles: dernieres.debutLe,
    prochainesReglesLe,
    prochainesReglesEntre: {
      debut: ajouterJours(dernieres.debutLe, estimations.dureeMin),
      fin: ajouterJours(dernieres.debutLe, estimations.dureeMax),
    },
    joursAvantProchaines,
    ovulationLe: ajouterJours(dernieres.debutLe, jourOvulation(estimations) - 1),
    ovulationParTest: parTest !== undefined,
    cycleInhabituellementLong: jourDuCycle > estimations.dureeMax + 7,
  };
}

/**
 * Repère tiré d'un test d'ovulation : l'ovulation suit en général le premier
 * test positif d'un jour environ. Il situe mieux qu'une moyenne, sans rien
 * confirmer pour autant.
 */
function ovulationParTest(
  debutCycle: string,
  journees: readonly JourneeCycle[],
  maintenant: string,
): string | undefined {
  const positif = journees
    .filter(
      (j) =>
        j.testOvulation === 'positif' &&
        joursEntre(debutCycle, j.date) >= 0 &&
        joursEntre(j.date, maintenant) >= 0,
    )
    .map((j) => j.date)
    .sort()[0];
  return positif ? ajouterJours(positif, 1) : undefined;
}

/** Les jours du cycle regroupés par phase, pour dessiner une frise. */
export function frisePhases(
  estimations: Estimations,
): { phase: CodePhase; debut: number; fin: number }[] {
  const frise: { phase: CodePhase; debut: number; fin: number }[] = [];

  for (let jour = 1; jour <= estimations.dureeCycle; jour++) {
    const phase = phasePourJour(jour, estimations);
    const dernier = frise[frise.length - 1];
    if (dernier && dernier.phase === phase) dernier.fin = jour;
    else frise.push({ phase, debut: jour, fin: jour });
  }

  return frise;
}
