/** Ce qui revient : une ligne enregistrée, des dates calculées. */
import { describe, expect, it } from 'vitest';
import type { Evenement } from '../types/calendrier';
import { prochainRappelAgenda, rappelsDus } from '../rappels/rappels';
import { ajouterMois, estJourCivil } from '../temps/jours';
import { evenementsAVenir, evenementsPasses } from './agenda';
import { marquesDuCouple } from './mois';
import { occurrencesEntre, prochaineOccurrence } from './recurrence';

const evenement = (modifications: Partial<Evenement> = {}): Evenement => ({
  id: 'e1',
  titre: 'Anniversaire de Marta',
  categorie: 'famille',
  debut: '2020-03-20',
  journeeEntiere: true,
  creePar: 'gaelle',
  creeLe: '2020-01-01T00:00:00.000Z',
  visibilite: 'couple',
  ...modifications,
});

describe('la prochaine occurrence', () => {
  it('tombe à la même date chaque année, et le jour même compris', () => {
    const e = evenement({ repetition: 'annee' });
    expect(prochaineOccurrence(e, '2026-03-20T23:00:00.000Z').debut).toBe(
      '2026-03-20',
    );
    expect(prochaineOccurrence(e, '2026-03-21T00:10:00.000Z').debut).toBe(
      '2027-03-20',
    );
  });

  it('garde l’heure écrite, et décale la fin d’autant', () => {
    const e = evenement({
      debut: '2026-01-02T19:00:00.000Z',
      fin: '2026-01-03T01:00:00.000Z',
      journeeEntiere: false,
      repetition: 'semaine',
    });
    const suivante = prochaineOccurrence(e, '2026-01-07T12:00:00.000Z');
    expect(suivante.debut).toBe('2026-01-09T19:00:00.000Z');
    expect(suivante.fin).toBe('2026-01-10T01:00:00.000Z');
  });

  it('ne reste pas au 28 après être passée par février', () => {
    const e = evenement({ debut: '2026-01-31', repetition: 'mois' });
    expect(prochaineOccurrence(e, '2026-02-10T00:00:00.000Z').debut).toBe(
      '2026-02-28',
    );
    expect(prochaineOccurrence(e, '2026-03-01T00:00:00.000Z').debut).toBe(
      '2026-03-31',
    );
    expect(ajouterMois('2024-02-29', 12)).toBe('2025-02-28');
    expect(ajouterMois('2024-02-29', 48)).toBe('2028-02-29');
    expect(ajouterMois('2026-12-15', 1)).toBe('2027-01-15');
  });

  it('rend tel quel ce qui ne revient pas ou ne se lit pas', () => {
    const unique = evenement();
    expect(prochaineOccurrence(unique, '2026-01-01T00:00:00.000Z')).toBe(unique);
    const illisible = evenement({ debut: 'jeudi', repetition: 'mois' });
    expect(prochaineOccurrence(illisible, '2026-01-01T00:00:00.000Z')).toBe(
      illisible,
    );
  });
});

describe('l’agenda et le calendrier', () => {
  it('ne le rangent jamais dans les passés', () => {
    const liste = [evenement({ repetition: 'annee' }), evenement({ id: 'e2' })];
    const maintenant = '2026-06-01T00:00:00.000Z';
    expect(evenementsAVenir(liste, maintenant).map((e) => e.debut)).toEqual([
      '2027-03-20',
    ]);
    expect(evenementsPasses(liste, maintenant).map((e) => e.id)).toEqual(['e2']);
  });

  it('marquent chaque occurrence, jamais avant la première', () => {
    const e = evenement({ debut: '2026-05-04', repetition: 'semaine' });
    const jours = occurrencesEntre(e, '2026-04-01', '2026-05-31').map(
      (o) => o.debut,
    );
    expect(jours).toEqual(['2026-05-04', '2026-05-11', '2026-05-18', '2026-05-25']);
    const marques = marquesDuCouple({ evenements: [e], annee: 2026 });
    expect(marques.filter((m) => m.jour.startsWith('2026-05'))).toHaveLength(4);
  });

  it('marquent tous les jours d’un séjour', () => {
    const e = evenement({ debut: '2026-05-04', fin: '2026-05-06' });
    expect(
      marquesDuCouple({ evenements: [e], annee: 2026 }).map((m) => m.jour),
    ).toEqual(['2026-05-04', '2026-05-05', '2026-05-06']);
  });
});

describe('les rappels', () => {
  const e = evenement({
    debut: '2026-01-02T19:00:00.000Z',
    journeeEntiere: false,
    repetition: 'semaine',
    rappelHeures: 3,
  });
  const dus = (deja: string[], maintenant: string) =>
    rappelsDus(
      { evenements: [e], projets: [], initiatives: [] },
      ['gaelle', 'rochambeau'],
      deja,
      maintenant,
    );

  it('partent une fois par occurrence', () => {
    const [premier] = dus([], '2026-01-09T17:00:00.000Z');
    expect(premier).toBeDefined();
    expect(dus([premier!.cle], '2026-01-09T18:00:00.000Z')).toEqual([]);
    expect(dus([premier!.cle], '2026-01-16T17:00:00.000Z')).toHaveLength(1);
  });

  it('donnent leur prochaine heure', () => {
    expect(
      prochainRappelAgenda([e], '2026-01-05T00:00:00.000Z')?.toISOString(),
    ).toBe('2026-01-09T16:00:00.000Z');
    expect(prochainRappelAgenda([evenement()])).toBeUndefined();
  });
});

it('un jour civil existe vraiment', () => {
  expect(estJourCivil('2028-02-29')).toBe(true);
  for (const faux of ['2026-02-31', '2026-13-01', '26-01-01', '', undefined]) {
    expect(estJourCivil(faux)).toBe(false);
  }
});
