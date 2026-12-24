import { describe, expect, it } from 'vitest';
import {
  comparerVersions,
  deciderMiseAJour,
  delaiEcoule,
  estLienDeMiseAJour,
  lireAnnonceVersion,
  type AnnonceVersion,
} from './version';

const maintenant = new Date('2026-12-24T12:00:00Z');
const ilYA = (jours: number) =>
  new Date(maintenant.getTime() - jours * 86_400_000).toISOString();

describe('la comparaison de versions', () => {
  it('compare des nombres, pas du texte', () => {
    expect(comparerVersions('0.9.0', '0.10.0')).toBeLessThan(0);
    expect(comparerVersions('1.0.0', '0.99.99')).toBeGreaterThan(0);
    expect(comparerVersions('0.5.0', '0.5.0')).toBe(0);
  });

  it('suit l’ordre des préversions', () => {
    const ordre = [
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0',
    ];
    for (let i = 1; i < ordre.length; i += 1) {
      expect(comparerVersions(ordre[i - 1]!, ordre[i]!)).toBeLessThan(0);
      expect(comparerVersions(ordre[i]!, ordre[i - 1]!)).toBeGreaterThan(0);
    }
    expect(comparerVersions('1.0.0+a', '1.0.0+b')).toBe(0);
  });

  it('refuse ce qui n’est pas une version', () => {
    for (const faux of ['', '1.0', 'v1.0.0', '1.0.0 ', '01.0.0', '1.0.0-']) {
      expect(comparerVersions(faux, '1.0.0')).toBeUndefined();
    }
  });
});

describe('les liens', () => {
  it('accepte https et le magasin de la plateforme', () => {
    expect(
      estLienDeMiseAJour('https://expo.dev/artifacts/eas/a.apk', 'android'),
    ).toBe(true);
    expect(
      estLienDeMiseAJour('market://details?id=com.lonlonbenu.app', 'android'),
    ).toBe(true);
    expect(estLienDeMiseAJour('itms-apps://apps.apple.com/app/id1', 'ios')).toBe(
      true,
    );
  });

  it('refuse le reste', () => {
    for (const lien of [
      'http://exemple.com/a.apk',
      'javascript:alert(1)',
      'intent://x#Intent;end',
      'file:///sdcard/a.apk',
      'itms-apps://apps.apple.com/app/id1',
      'https://play.google.com@ailleurs.tld/a.apk',
      'https://exemple.com\\@ailleurs.tld',
      'https://',
      ' https://exemple.com',
      'https://exemple.com/a b',
      undefined,
    ]) {
      expect(estLienDeMiseAJour(lien, 'android')).toBe(false);
    }
  });
});

describe('la lecture de l’annonce', () => {
  it('écarte une annonce incohérente', () => {
    expect(lireAnnonceVersion(null)).toBeUndefined();
    expect(lireAnnonceVersion({ derniere: 'demain' })).toBeUndefined();
    expect(
      lireAnnonceVersion({ derniere: '0.6.0', minimale: '0.7.0' }),
    ).toBeUndefined();
  });

  it('ne garde que les liens sûrs et trois nouveautés', () => {
    expect(
      lireAnnonceVersion({
        derniere: '0.6.0',
        liens: { android: 'https://exemple.com/a.apk', ios: 'http://non.sur' },
        nouveautes: ['a', '', 4, 'b', 'c', 'd'],
      }),
    ).toEqual({
      derniere: '0.6.0',
      liens: { android: 'https://exemple.com/a.apk' },
      nouveautes: ['a', 'b', 'c'],
    });
  });
});

describe('la décision', () => {
  const annonce: AnnonceVersion = {
    derniere: '0.7.0',
    minimale: '0.5.0',
    liens: { android: 'https://exemple.com/a.apk' },
    nouveautes: [],
  };
  const decider = (options: Partial<Parameters<typeof deciderMiseAJour>[0]> = {}) =>
    deciderMiseAJour({
      installee: '0.5.0',
      annonce,
      plateforme: 'android',
      maintenant,
      ...options,
    }).sorte;

  it('se tait quand il n’y a rien à dire', () => {
    expect(decider({ annonce: undefined })).toBe('rien');
    expect(decider({ installee: '0.7.0' })).toBe('rien');
    expect(decider({ installee: '0.8.0' })).toBe('rien');
    expect(decider({ installee: '' })).toBe('rien');
  });

  it('ne bloque jamais sans lien où aller', () => {
    expect(decider({ installee: '0.4.0', plateforme: 'ios' })).toBe('rien');
  });

  it('propose, respecte le report trois jours, puis repropose', () => {
    expect(decider()).toBe('proposer');
    expect(decider({ reporteeLe: ilYA(2.9) })).toBe('reportee');
    expect(decider({ reporteeLe: ilYA(3) })).toBe('proposer');
  });

  it('exige sous le minimum, même après un report', () => {
    expect(decider({ installee: '0.4.9', reporteeLe: ilYA(1) })).toBe('exiger');
  });
});

describe('le délai', () => {
  it('laisse passer sans date, avec une date illisible ou à venir', () => {
    expect(delaiEcoule(undefined, maintenant, 1000)).toBe(true);
    expect(delaiEcoule('?', maintenant, 1000)).toBe(true);
    expect(delaiEcoule(ilYA(-1), maintenant, 1000)).toBe(true);
    expect(delaiEcoule(maintenant.toISOString(), maintenant, 1000)).toBe(false);
  });
});
