import {
  frisePhases,
  joursEntre,
  type CodePhase,
  type DetailsOuverts,
  type EtatCycle,
} from '@lonlonbenu/shared';
import type { DonneesRoue } from './RoueCycle';

export function roueDepuisEtat(etat: EtatCycle): DonneesRoue {
  return {
    jourDuCycle: etat.jourDuCycle,
    dureeCycle: etat.estimations.dureeCycle,
    phase: etat.phase,
    segments: frisePhases(etat.estimations),
  };
}

/** La même roue, à partir des seules dates ouvertes au partenaire. */
export function roueDepuisDates(
  dates: NonNullable<DetailsOuverts['dates']>,
  phase: CodePhase,
): DonneesRoue {
  const premier = dates.phases[0]?.debut;
  return {
    jourDuCycle: dates.jourDuCycle,
    dureeCycle: dates.dureeCycle,
    phase,
    segments: premier
      ? dates.phases.map((p) => ({
          phase: p.phase,
          debut: joursEntre(premier, p.debut) + 1,
          fin: joursEntre(premier, p.fin) + 1,
        }))
      : [],
  };
}
