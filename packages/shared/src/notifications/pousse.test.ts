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

  it('annonce un appel sans dire qui appelle, sur un canal à lui', () => {
    expect(phrasePoussee('appel', 1)).toBe('Votre partenaire vous appelle.');
    expect(canalPour('appel')).toBe('appels');
    expect(cheminPour('appel')).toBe('/chat');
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

  it('garde le fuseau s’il existe, l’ignore sinon', () => {
    const avec = (fuseau: string) =>
      lirePreferences({ ...PREFERENCES_PAR_DEFAUT, fuseau })?.fuseau;
    expect(avec('Africa/Porto-Novo')).toBe('Africa/Porto-Novo');
    expect(avec('Lune/Tranquillité')).toBeUndefined();
  });

  it('refuse ce qui ferait échouer chaque envoi', () => {
    const silence = { actif: true, debut: '2', fin: '07:30' };
    expect(lirePreferences({ ...PREFERENCES_PAR_DEFAUT, silence })).toBeUndefined();
    expect(lirePreferences({})).toBeUndefined();
    expect(lirePreferences(null)).toBeUndefined();
  });
});

describe('une connexion inconnue', () => {
  it('ne se compte jamais, sonne fort et ouvre les appareils', () => {
    expect(phrasePoussee('connexion', 3)).toBe(
      'Nouvelle connexion à votre compte.',
    );
    expect(canalPour('connexion')).toBe('messages');
    expect(cheminPour('connexion')).toBe('/appareils');
  });
});
