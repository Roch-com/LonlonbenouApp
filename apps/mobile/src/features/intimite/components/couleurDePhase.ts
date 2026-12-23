import type { CodePhase, Theme } from '@lonlonbenu/shared';

/** Une teinte par phase, la même dans la roue, le calendrier et l'accueil. */
export function couleurDePhase(phase: CodePhase, colors: Theme['colors']): string {
  switch (phase) {
    case 'menstruelle':
      return colors.phaseMenstruelle;
    case 'folliculaire':
      return colors.phaseFolliculaire;
    case 'ovulatoire':
      return colors.phaseOvulatoire;
    case 'luteale':
      return colors.phaseLuteale;
    case 'spm':
      return colors.phaseSpm;
  }
}
