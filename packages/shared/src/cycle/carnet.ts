/**
 * Pôle ④ — le carnet : calendrier, historique et tendances.
 *
 * Tout ce fichier travaille sur les données brutes de la personne concernée. Il
 * ne sert qu'à **son** écran : rien de ce qu'il rend ne doit entrer dans une
 * réponse destinée au partenaire, dont la seule porte reste `vuePartenaire`.
 */

import { ajouterJours, joursEntre } from '../temps/jours';
import {
  definitionPhase,
  definitionSymptome,
  type CodePhase,
  type Regles,
  type Symptome,
  type TypeSymptome,
} from '../types/cycle';
import {
  DUREE_CYCLE_MAX,
  DUREE_CYCLE_MIN,
  estimer,
  phasePourJour,
  reglesTriees,
  type EtatCycle,
} from './calcul';
import { fenetreFertile } from './fertilite';

export interface JourDuCarnet {
  /** Règles réellement saisies ce jour-là. */
  regles?: boolean;
  /** Règles estimées, jamais confondues à l'écran avec les précédentes. */
  reglesPrevues?: boolean;
  /** Dans la fourchette, mais hors de l'estimation centrale. */
  reglesPossibles?: boolean;
  fertile?: boolean;
  ovulation?: boolean;
}

/** Cycles projetés. Au-delà, les marges s'additionnent et ne disent plus rien. */
const CYCLES_PROJETES = 3;

/**
 * Jours marqués du calendrier, par date `YYYY-MM-DD`.
 *
 * @param avecFertilite N'est vrai qu'en mode « désir d'enfant » : hors de ce
 * mode, un calendrier de jours fertiles se lirait comme une méthode de
 * contraception, ce que ce module n'est pas.
 */
export function calendrierDuCarnet(
  regles: readonly Regles[],
  etat: EtatCycle | undefined,
  avecFertilite = false,
): Record<string, JourDuCarnet> {
  const jours: Record<string, JourDuCarnet> = {};
  const marquer = (jour: string, marque: JourDuCarnet) => {
    jours[jour] = { ...jours[jour], ...marque };
  };
  const plage = (debut: string, fin: string, marque: JourDuCarnet) => {
    const longueur = joursEntre(debut, fin);
    for (let i = 0; i <= longueur; i++) marquer(ajouterJours(debut, i), marque);
  };

  for (const entree of regles) {
    // Sans date de fin, seul le premier jour est un fait.
    plage(entree.debutLe, entree.finLe ?? entree.debutLe, { regles: true });
  }
  if (!etat) return jours;

  // Le repère d'un test ne vaut que pour le cycle où il a été fait.
  const estimations = { ...etat.estimations, ovulationAu: undefined };
  const dernieres = regles.find((r) => r.debutLe === etat.debutDernieresRegles);
  if (dernieres && !dernieres.finLe) {
    for (let i = 1; i < estimations.dureeRegles; i++) {
      marquer(ajouterJours(etat.debutDernieresRegles, i), { reglesPrevues: true });
    }
  }

  let debut = etat.debutDernieresRegles;
  for (let cycle = 0; cycle < CYCLES_PROJETES; cycle++) {
    if (avecFertilite) {
      const fenetre = fenetreFertile(
        debut,
        estimations,
        cycle === 0 && etat.ovulationParTest ? etat.ovulationLe : undefined,
      );
      plage(fenetre.debut, fenetre.fin, { fertile: true });
      marquer(fenetre.ovulation, { ovulation: true });
    }

    const prochain = ajouterJours(debut, estimations.dureeCycle);
    // La fourchette n'est dessinée que pour les prochaines règles.
    if (cycle === 0) {
      plage(etat.prochainesReglesEntre.debut, etat.prochainesReglesEntre.fin, {
        reglesPossibles: true,
      });
    }
    plage(prochain, ajouterJours(prochain, estimations.dureeRegles - 1), {
      reglesPrevues: true,
    });
    debut = prochain;
  }

  return jours;
}

export interface CyclePasse {
  id: string;
  debutLe: string;
  finLe?: string;
  /** Durée des règles, quand la fin a été saisie. */
  dureeRegles?: number;
  /** Absente pour le cycle en cours. */
  dureeCycle?: number;
  /** L'intervalle est hors des bornes : il ne compte pas dans les moyennes. */
  ecarte?: boolean;
}

/** Les cycles saisis, du plus récent au plus ancien. */
export function historiqueDesCycles(regles: readonly Regles[]): CyclePasse[] {
  const triees = reglesTriees(regles);
  return triees.map((entree, i) => {
    const suivantes = triees[i - 1];
    const dureeCycle = suivantes
      ? joursEntre(entree.debutLe, suivantes.debutLe)
      : undefined;
    return {
      id: entree.id,
      debutLe: entree.debutLe,
      ...(entree.finLe
        ? {
            finLe: entree.finLe,
            dureeRegles: joursEntre(entree.debutLe, entree.finLe) + 1,
          }
        : {}),
      ...(dureeCycle !== undefined ? { dureeCycle } : {}),
      ...(dureeCycle !== undefined &&
      (dureeCycle < DUREE_CYCLE_MIN || dureeCycle > DUREE_CYCLE_MAX)
        ? { ecarte: true }
        : {}),
    };
  });
}

export interface TendanceSymptome {
  type: TypeSymptome;
  /** Nombre de cycles différents où il a été noté. */
  cycles: number;
  phase: CodePhase;
  /** Phrase prête à afficher : un constat, jamais une cause. */
  lecture: string;
}

/** Un symptôme noté sur un seul cycle est un jour, pas une tendance. */
const CYCLES_POUR_TENDANCE = 2;

/**
 * Ce qui revient d'un cycle à l'autre. Chaque symptôme est situé dans le cycle
 * où il a été noté, avec la durée réelle de ce cycle quand elle est connue.
 */
export function tendancesDesSymptomes(
  symptomes: readonly Symptome[],
  regles: readonly Regles[],
  dureeDeclaree?: number,
): TendanceSymptome[] {
  const triees = reglesTriees(regles);
  const estimations = estimer(regles, dureeDeclaree);
  const releves = new Map<
    TypeSymptome,
    { cycles: Set<string>; phases: Map<CodePhase, number> }
  >();

  for (const symptome of symptomes) {
    const rang = triees.findIndex((r) => r.debutLe <= symptome.date);
    if (rang < 0) continue;
    const debut = triees[rang]!.debutLe;
    const suivantes = triees[rang - 1];
    const reelle = suivantes ? joursEntre(debut, suivantes.debutLe) : undefined;
    // Un cycle hors bornes ne permet pas de situer une phase.
    if (
      reelle !== undefined &&
      (reelle < DUREE_CYCLE_MIN || reelle > DUREE_CYCLE_MAX)
    ) {
      continue;
    }
    const dureeCycle = reelle ?? estimations.dureeCycle;
    const phase = phasePourJour(
      Math.min(joursEntre(debut, symptome.date) + 1, dureeCycle),
      { ...estimations, dureeCycle },
    );

    const releve = releves.get(symptome.type) ?? {
      cycles: new Set<string>(),
      phases: new Map<CodePhase, number>(),
    };
    releve.cycles.add(debut);
    releve.phases.set(phase, (releve.phases.get(phase) ?? 0) + 1);
    releves.set(symptome.type, releve);
  }

  return [...releves]
    .filter(([, r]) => r.cycles.size >= CYCLES_POUR_TENDANCE)
    .map(([type, r]) => {
      const phase = [...r.phases].sort((a, b) => b[1] - a[1])[0]![0];
      return {
        type,
        cycles: r.cycles.size,
        phase,
        lecture: `${definitionSymptome(type).libelle} : noté sur ${r.cycles.size} cycles, le plus souvent en période «\u00a0${definitionPhase(phase).libelle}\u00a0».`,
      };
    })
    .sort((a, b) => b.cycles - a.cycles);
}
