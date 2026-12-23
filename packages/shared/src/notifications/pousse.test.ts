import { describe, expect, it } from 'vitest';
import { canalPour, cheminPour, phrasePoussee } from './pousse';
import { CATEGORIES, lirePreferences, PREFERENCES_PAR_DEFAUT } from './preferences';

describe('phrases poussées', () => {
  it('ne nomme jamais le sujet d’un rappel, qui peut être le cycle', () => {
    expect(phrasePoussee('rappel', 1)).toBe('Quelque chose vous attend.');
  });

  it('regroupe, sauf un SOS qui garde ses mots', () => {
    expect(phrasePoussee('message', 3)).toBe('3 choses vous attendent.');
    expect(phrasePoussee('sos', 3)).toContain('besoin d’aide');
  });

  it('donne un canal et un écran à chaque catégorie', () => {
    for (const { code } of CATEGORIES) {
      expect(canalPour(code)).toBeTruthy();
      expect(cheminPour(code)).toMatch(/^\//);
    }
  });

  it('ouvre l’accueil quand la catégorie est inconnue', () => {
    expect(cheminPour(undefined)).toBe('/');
    expect(cheminPour('toString')).toBe('/');
  });
});

describe('préférences venues du réseau', () => {
  it('rend à l’identique ce que le téléphone a réglé', () => {
    const reglees = {
      ...PREFERENCES_PAR_DEFAUT,
      parCategorie: { ...PREFERENCES_PAR_DEFAUT.parCategorie, message: 'jamais' },
      pauseJusqua: '2026-01-01T00:00:00.000Z',
    };
    expect(lirePreferences(JSON.parse(JSON.stringify(reglees)))).toEqual(reglees);
  });

  it('refuse ce qui ferait échouer chaque envoi', () => {
    const silence = { actif: true, debut: '2', fin: '07:30' };
    expect(lirePreferences({ ...PREFERENCES_PAR_DEFAUT, silence })).toBeUndefined();
    expect(lirePreferences({})).toBeUndefined();
    expect(lirePreferences(null)).toBeUndefined();
  });
});
