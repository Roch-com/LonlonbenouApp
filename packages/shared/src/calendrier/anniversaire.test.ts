import { describe, expect, it } from 'vitest';
import type { Evenement } from '../types/calendrier';
import { anniversaireDansAgenda, evenementAnniversaire } from './anniversaire';

const debut = (naissance: string, aujourdhui: string) =>
  evenementAnniversaire('Gaëlle', naissance, aujourdhui).debut;

describe('anniversaire dans l’agenda', () => {
  it('commence à la prochaine date', () => {
    expect(debut('1995-06-12', '2026-03-01')).toBe('2026-06-12');
    expect(debut('1995-06-12', '2026-06-12')).toBe('2026-06-12');
    expect(debut('1995-06-12', '2026-06-13')).toBe('2027-06-12');
  });

  it('tient un 29 février les années qui n’en ont pas', () => {
    expect(debut('1996-02-29', '2027-01-01')).toBe('2027-02-28');
    expect(debut('1996-02-29', '2028-01-01')).toBe('2028-02-29');
  });

  it('ne livre jamais l’année de naissance', () => {
    const evenement = evenementAnniversaire('Gaëlle', '1995-06-12', '2026-03-01');
    expect(JSON.stringify(evenement)).not.toContain('1995');
  });

  it('ne reconnaît que le sien', () => {
    const mien = {
      ...evenementAnniversaire('Gaëlle', '1995-06-12', '2026-03-01'),
      id: 'e1',
      creePar: 'g',
    } as unknown as Evenement;
    expect(anniversaireDansAgenda([mien], 'g', 'Gaëlle')?.id).toBe('e1');
    expect(anniversaireDansAgenda([mien], 'r', 'Gaëlle')).toBeUndefined();
    const autre = { ...mien, titre: 'Anniversaire de maman' };
    expect(anniversaireDansAgenda([autre], 'g', 'Gaëlle')).toBeUndefined();
  });
});
