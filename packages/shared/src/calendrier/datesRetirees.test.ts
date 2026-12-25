/** Une seule date d'une série : elle en sort, les autres ne bougent pas. */
import { describe, expect, it } from 'vitest';
import type { Evenement } from '../types/calendrier';
import { prochainRappelAgenda, rappelsDus } from '../rappels/rappels';
import { evenementsAVenir } from './agenda';
import { marquesDuCouple } from './mois';
import {
  datesRetireesApres,
  occurrenceDu,
  occurrencesEntre,
  prochaineOccurrence,
  sansLaDate,
} from './recurrence';

const serie = (modifications: Partial<Evenement> = {}): Evenement => ({
  id: 'e1',
  titre: 'Dîner du vendredi',
  categorie: 'a_deux',
  debut: '2027-01-01T19:00:00.000Z',
  journeeEntiere: false,
  creePar: 'gaelle',
  creeLe: '2026-12-01T00:00:00.000Z',
  visibilite: 'couple',
  repetition: 'semaine',
  ...modifications,
});

const jours = (e: Evenement) =>
  occurrencesEntre(e, '2027-01-01', '2027-01-31').map((o) => o.debut.slice(0, 10));

describe('une date retirée d’une série', () => {
  it('disparaît seule, y compris la première', () => {
    expect(jours(sansLaDate(serie(), '2027-01-15')!)).toEqual([
      '2027-01-01',
      '2027-01-08',
      '2027-01-22',
      '2027-01-29',
    ]);
    expect(jours(sansLaDate(serie(), '2027-01-01')!)[0]).toBe('2027-01-08');
  });

  it('laisse la suivante devenir la prochaine, partout', () => {
    const e = sansLaDate(sansLaDate(serie(), '2027-01-08')!, '2027-01-15')!;
    const maintenant = '2027-01-05T12:00:00.000Z';
    expect(prochaineOccurrence(e, maintenant).debut).toBe(
      '2027-01-22T19:00:00.000Z',
    );
    expect(evenementsAVenir([e], maintenant)[0]!.debut.slice(0, 10)).toBe(
      '2027-01-22',
    );
    const marques = marquesDuCouple({ evenements: [e], annee: 2027 });
    expect(marques.map((m) => m.jour)).not.toContain('2027-01-15');
  });

  it('ne sonne plus', () => {
    const e = sansLaDate(serie({ rappelHeures: 1 }), '2027-01-08')!;
    const sources = { evenements: [e], projets: [], initiatives: [] };
    expect(
      rappelsDus(
        sources,
        ['gaelle', 'rochambeau'],
        new Set(),
        '2027-01-08T18:30:00.000Z',
      ),
    ).toEqual([]);
    expect(prochainRappelAgenda([e], '2027-01-05T00:00:00.000Z')).toEqual(
      new Date('2027-01-15T18:00:00.000Z'),
    );
  });

  it('refuse un jour où la série ne passe pas, ou déjà retiré', () => {
    expect(sansLaDate(serie(), '2027-01-16')).toBeUndefined();
    expect(sansLaDate(serie(), '2026-12-25')).toBeUndefined();
    expect(sansLaDate(serie({ repetition: undefined }), '2027-01-01')).toBe(
      undefined,
    );
    expect(sansLaDate(serie({ debut: 'illisible' }), '2027-01-01')).toBeUndefined();
    const une = sansLaDate(serie(), '2027-01-15')!;
    expect(sansLaDate(une, '2027-01-15')).toBeUndefined();
  });

  it('se retrouve au jour touché, même en fin de mois court', () => {
    const e = serie({
      debut: '2027-01-31',
      journeeEntiere: true,
      repetition: 'mois',
    });
    expect(occurrenceDu(e, '2027-02-28')?.debut).toBe('2027-02-28');
    expect(
      occurrenceDu(sansLaDate(e, '2027-02-28')!, '2027-02-28'),
    ).toBeUndefined();
    expect(occurrenceDu(e, '2027-03-31')?.debut).toBe('2027-03-31');
  });

  it('marque chaque jour d’un séjour avec la date de son occurrence', () => {
    const sejour = serie({
      debut: '2027-05-04',
      fin: '2027-05-06',
      journeeEntiere: true,
      repetition: 'annee',
    });
    const mai = marquesDuCouple({ evenements: [sejour], annee: 2028 }).filter((m) =>
      m.jour.startsWith('2028-05'),
    );
    expect(mai.map((m) => m.jour)).toEqual([
      '2028-05-04',
      '2028-05-05',
      '2028-05-06',
    ]);
    expect(new Set(mai.map((m) => m.date))).toEqual(new Set(['2028-05-04']));
  });

  it('reste retirée quand la série change, tant qu’elle y passe encore', () => {
    const retirees = ['2027-01-15', '2027-01-22'];
    expect(datesRetireesApres(serie({ titre: 'Resto' }), retirees)).toEqual(
      retirees,
    );
    expect(
      datesRetireesApres(serie({ debut: '2027-01-02T19:00:00.000Z' }), retirees),
    ).toBeUndefined();
    expect(
      datesRetireesApres(serie({ repetition: undefined }), retirees),
    ).toBeUndefined();
  });
});
