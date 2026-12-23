/** Cycles irréguliers, fin des règles, tests d'ovulation, calendrier et tendances. */
import { describe, expect, it } from 'vitest';
import type { Regles, Symptome } from '../types/cycle';
import { ajouterJours, joursEntre } from '../temps/jours';
import { estimer, etatDuCycle } from './calcul';
import {
  calendrierDuCarnet,
  historiqueDesCycles,
  tendancesDesSymptomes,
} from './carnet';
import { fenetreFertile } from './fertilite';
import { rappelsPrivesDuCycle } from './rappelsPrives';

/** Des règles séparées par les intervalles donnés, à partir du 1er janvier. */
function cycles(intervalles: number[], dureeRegles?: number): Regles[] {
  let debutLe = '2026-01-01';
  const dates = [debutLe];
  for (const i of intervalles) dates.push((debutLe = ajouterJours(debutLe, i)));
  return dates.map((d) => ({
    id: d,
    debutLe: d,
    ...(dureeRegles ? { finLe: ajouterJours(d, dureeRegles - 1) } : {}),
    saisiLe: `${d}T08:00:00.000Z`,
  }));
}
const derniere = (r: Regles[]) => r[r.length - 1]!.debutLe;

describe('cycles irréguliers', () => {
  it('compte les cycles longs au lieu de les effacer', () => {
    const e = estimer(cycles([45, 38, 49]));
    expect(e.cyclesObserves).toBe(3);
    expect(e.dureeCycle).toBe(44);
    expect(e).toMatchObject({ dureeMin: 38, dureeMax: 49, irregulier: true });
  });

  it('reconnaît une saisie oubliée à ce qu’elle double la durée habituelle', () => {
    const e = estimer(cycles([28, 56, 28, 29]));
    expect(e.cyclesObserves).toBe(3);
    expect(e.dureeCycle).toBe(28);
    expect(e.irregulier).toBe(false);
  });

  it('annonce une fourchette qui contient toujours l’estimation', () => {
    for (const intervalles of [[], [28], [28, 28], [24, 36, 30], [45, 38, 49]]) {
      const regles = cycles(intervalles);
      const etat = etatDuCycle(regles, derniere(regles))!;
      expect(etat.prochainesReglesEntre.debut < etat.prochainesReglesLe).toBe(true);
      expect(etat.prochainesReglesLe < etat.prochainesReglesEntre.fin).toBe(true);
    }
  });

  it('élargit la fenêtre fertile pour couvrir le cycle court et le long', () => {
    const regles = cycles([24, 36, 30]);
    const fenetre = fenetreFertile(derniere(regles), estimer(regles));
    const debut = derniere(regles);
    expect(fenetre.elargie).toBe(true);
    // Ovulation au jour 10 (cycle de 24) à 22 (cycle de 36).
    expect(joursEntre(debut, fenetre.debut) + 1).toBe(5);
    expect(joursEntre(debut, fenetre.fin) + 1).toBe(23);
  });
});

describe('état du cycle en cours', () => {
  it('suit la fin réelle des règles plutôt que la moyenne', () => {
    const regles = [
      { id: 'a', debutLe: '2026-03-01', finLe: '2026-03-03', saisiLe: '' },
    ];
    expect(etatDuCycle(regles, '2026-03-04')?.phase).toBe('folliculaire');
  });

  it('ignore une date future au lieu de tout faire disparaître', () => {
    const regles = [
      { id: 'a', debutLe: '2026-03-01', saisiLe: '' },
      { id: 'b', debutLe: '2026-04-20', saisiLe: '' },
    ];
    expect(etatDuCycle(regles, '2026-03-10')?.jourDuCycle).toBe(10);
  });

  it('se cale sur un test d’ovulation positif du cycle en cours', () => {
    const regles = [{ id: 'a', debutLe: '2026-03-01', saisiLe: '' }];
    const avec = (date: string) =>
      etatDuCycle(regles, '2026-03-20', undefined, [
        { date, testOvulation: 'positif' },
      ])!;

    expect(avec('2026-03-18')).toMatchObject({
      ovulationLe: '2026-03-19',
      ovulationParTest: true,
      phase: 'ovulatoire',
    });
    // Celui d'un cycle précédent ne dit rien de celui-ci.
    expect(avec('2026-02-18')).toMatchObject({
      ovulationLe: '2026-03-14',
      ovulationParTest: false,
    });
  });
});

describe('calendrier du carnet', () => {
  const regles = cycles([28, 28], 5);
  const etat = etatDuCycle(regles, derniere(regles));

  it('distingue ce qui a été saisi de ce qui est estimé', () => {
    const jours = calendrierDuCarnet(regles, etat);
    expect(jours['2026-01-03']).toEqual({ regles: true });
    expect(jours[etat!.prochainesReglesLe]).toMatchObject({ reglesPrevues: true });
    expect(jours[etat!.prochainesReglesLe]?.regles).toBeUndefined();
  });

  it('ne montre la fertilité qu’en mode désir d’enfant', () => {
    const fertile = (avec: boolean) =>
      Object.values(calendrierDuCarnet(regles, etat, avec)).filter(
        (j) => j.fertile || j.ovulation,
      ).length;
    expect(fertile(false)).toBe(0);
    expect(fertile(true)).toBeGreaterThan(0);
  });
});

describe('historique et tendances', () => {
  it('donne la durée de chaque cycle, sauf celui en cours', () => {
    const [enCours, precedent] = historiqueDesCycles(cycles([30], 4));
    expect(enCours?.dureeCycle).toBeUndefined();
    expect(precedent).toMatchObject({ dureeCycle: 30, dureeRegles: 4 });
  });

  const crampes = (date: string): Symptome => ({
    id: date,
    date,
    type: 'crampes',
    intensite: 2,
  });

  it('n’appelle tendance que ce qui revient sur plusieurs cycles', () => {
    const regles = cycles([28, 28]);
    expect(
      tendancesDesSymptomes([crampes('2026-01-01'), crampes('2026-01-02')], regles),
    ).toEqual([]);

    const [tendance] = tendancesDesSymptomes(
      [crampes('2026-01-01'), crampes('2026-01-30')],
      regles,
    );
    expect(tendance).toMatchObject({ cycles: 2, phase: 'menstruelle' });
    expect(tendance?.lecture).not.toMatch(/à cause|parce que|hormone/i);
  });
});

describe('rappels privés', () => {
  const regles = cycles([28, 28]);
  const partage = {
    porteuseId: 'g',
    niveau: 'aucun' as const,
    rappels: true,
    majLe: '',
  };
  const rappels = (jour: string, reglage = {}) =>
    rappelsPrivesDuCycle(
      { ...partage, ...reglage },
      etatDuCycle(regles, jour),
      regles,
      jour,
    );
  const debut = derniere(regles);

  it('préviennent à l’approche, ni avant ni après', () => {
    expect(rappels(ajouterJours(debut, 20))).toHaveLength(0);
    expect(rappels(ajouterJours(debut, 26))).toHaveLength(1);
    expect(rappels(ajouterJours(debut, 29))).toHaveLength(0);
  });

  it('ne parlent de la fenêtre qu’en mode désir d’enfant', () => {
    const jour = ajouterJours(debut, 7);
    expect(rappels(jour)).toHaveLength(0);
    expect(rappels(jour, { desirEnfant: true })).toHaveLength(1);
    expect(rappels(jour, { desirEnfant: true, rappels: false })).toHaveLength(0);
  });
});
