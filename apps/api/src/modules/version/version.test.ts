import { describe, expect, it } from 'vitest';
import { creerServeur } from '../../serveur.ts';
import { monterServeur } from '../../tests/aide.ts';
import { lireAnnonceDepuisEnv } from './version.routes.ts';

const COMPLET = {
  LONLONBENU_VERSION_DERNIERE: '0.6.0',
  LONLONBENU_VERSION_MINIMALE: '0.5.0',
  LONLONBENU_LIEN_ANDROID: 'https://exemple.com/lonlonbenu.apk',
  LONLONBENU_LIEN_IOS: 'itms-apps://apps.apple.com/app/id1',
  LONLONBENU_NOUVEAUTES: 'Photo de profil | Conversation plus rapide',
};

describe('l’annonce lue dans l’environnement', () => {
  it('se tait sans configuration', () => {
    expect(lireAnnonceDepuisEnv({})).toEqual({ invalides: [] });
    // Render crée les variables vides avant qu'on les remplisse.
    expect(lireAnnonceDepuisEnv({ LONLONBENU_VERSION_DERNIERE: ' ' })).toEqual({
      invalides: [],
    });
  });

  it('lit une configuration complète', () => {
    expect(lireAnnonceDepuisEnv(COMPLET)).toEqual({
      annonce: {
        derniere: '0.6.0',
        minimale: '0.5.0',
        liens: {
          android: 'https://exemple.com/lonlonbenu.apk',
          ios: 'itms-apps://apps.apple.com/app/id1',
        },
        nouveautes: ['Photo de profil', 'Conversation plus rapide'],
      },
      invalides: [],
    });
  });

  it.each([
    ['LONLONBENU_VERSION_DERNIERE', 'six'],
    ['LONLONBENU_VERSION_MINIMALE', '0.7.0'],
    ['LONLONBENU_VERSION_MINIMALE', 'abc'],
    ['LONLONBENU_LIEN_ANDROID', 'http://exemple.com/a.apk'],
    ['LONLONBENU_LIEN_IOS', 'market://details?id=x'],
  ])('n’annonce rien quand %s vaut « %s », et la nomme', (nom, valeur) => {
    const lecture = lireAnnonceDepuisEnv({ ...COMPLET, [nom]: valeur });
    expect(lecture.annonce).toBeUndefined();
    expect(lecture.invalides).toContain(nom);
  });

  it('exige au moins un lien', () => {
    const lecture = lireAnnonceDepuisEnv({ LONLONBENU_VERSION_DERNIERE: '0.6.0' });
    expect(lecture.annonce).toBeUndefined();
    expect(lecture.invalides).toHaveLength(2);
  });
});

describe('GET /version', () => {
  it('répond sans jeton ni base, et se laisse mettre en cache', async () => {
    const { app } = await monterServeur({
      verifierLaBase: async () => {
        throw new Error('la base ne doit pas être sollicitée');
      },
    });
    const reponse = await app.inject({ method: 'GET', url: '/version' });

    expect(reponse.statusCode).toBe(200);
    expect(reponse.json()).toEqual({ annonce: null });
    expect(reponse.headers['cache-control']).toBe('public, max-age=300');
  });

  it('rend l’annonce', async () => {
    const { annonce } = lireAnnonceDepuisEnv(COMPLET);
    const { app } = await creerServeur({ annonceVersion: annonce! });
    const reponse = await app.inject({ method: 'GET', url: '/version' });

    expect(reponse.json()).toEqual({ annonce });
  });
});
