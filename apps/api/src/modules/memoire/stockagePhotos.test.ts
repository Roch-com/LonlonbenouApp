import { describe, expect, it, vi } from 'vitest';
import {
  creerStockageDepuisEnv,
  creerStockagePhotos,
  signerAdresse,
} from './stockagePhotos.ts';

const CONFIG = {
  adresse: 'https://compte.r2.cloudflarestorage.com',
  compartiment: 'album',
  cleAcces: 'cle',
  cleSecrete: 'secret',
};

const repondant = (statut: number, corps = '') =>
  vi.fn(async () => new Response(corps || null, { status: statut }));

describe('signature', () => {
  it('retombe sur l’exemple publié par AWS', () => {
    const adresse = signerAdresse({
      methode: 'GET',
      adresse: 'https://examplebucket.s3.amazonaws.com/test.txt',
      cleAcces: 'AKIAIOSFODNN7EXAMPLE',
      cleSecrete: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      region: 'us-east-1',
      dureeS: 86_400,
      quand: new Date('2013-05-24T00:00:00Z'),
    });
    expect(new URL(adresse).searchParams.get('X-Amz-Signature')).toBe(
      'aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404',
    );
  });

  it('engage le poids annoncé, et ne laisse pas fuir la clé secrète', () => {
    const stockage = creerStockagePhotos(CONFIG);
    const lien = stockage.lienDepot('abc', 'pleine', 1234);
    expect(lien).toContain('/album/photos/abc/pleine?');
    expect(lien).toContain('content-length%3Bhost');
    expect(lien).not.toContain('secret');
    expect(lien).not.toBe(stockage.lienDepot('abc', 'pleine', 1235));
  });
});

describe('destruction', () => {
  it('retire les deux tailles, et accepte qu’elles n’y soient plus', async () => {
    const fetch = repondant(404);
    await creerStockagePhotos({ ...CONFIG, fetch }).detruire('abc');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('lève si l’image a pu survivre', async () => {
    const stockage = creerStockagePhotos({ ...CONFIG, fetch: repondant(500) });
    await expect(stockage.detruire('abc')).rejects.toThrow();
  });
});

describe('vérification', () => {
  it.each([
    [404, '<Code>NoSuchKey</Code>', 'ok'],
    [404, '<Code>NoSuchBucket</Code>', 'compartiment_introuvable'],
    [403, '<Code>SignatureDoesNotMatch</Code>', 'acces_refuse'],
  ])('%i %s → %s', async (statut, corps, attendu) => {
    const fetch = repondant(statut, corps);
    expect(await creerStockagePhotos({ ...CONFIG, fetch }).verifier()).toBe(
      attendu,
    );
  });
});

describe('configuration', () => {
  const env = {
    LONLONBENU_R2_COMPTE: ' compte ',
    LONLONBENU_R2_COMPARTIMENT: 'album',
    LONLONBENU_R2_CLE_ACCES: 'cle',
    LONLONBENU_R2_CLE_SECRETE: 'secret',
  };

  it('attend que tout y soit', () => {
    expect(creerStockageDepuisEnv({})).toBeUndefined();
    expect(
      creerStockageDepuisEnv({ ...env, LONLONBENU_R2_CLE_SECRETE: '' }),
    ).toBeUndefined();
  });

  it('accepte l’adresse entière, et ne fait pas tomber le serveur sinon', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const avec = (compte: string) =>
      creerStockageDepuisEnv({ ...env, LONLONBENU_R2_COMPTE: compte });
    expect(
      avec('https://compte.r2.cloudflarestorage.com/album')!.lienLecture(
        'a',
        'pleine',
      ),
    ).toMatch(/^https:\/\/compte\.r2\.cloudflarestorage\.com\/album\/photos/);
    expect(avec('pas un compte')).toBeUndefined();
  });

  it('pardonne une espace collée, et suit une adresse européenne', () => {
    expect(creerStockageDepuisEnv(env)!.lienLecture('a', 'vignette')).toMatch(
      /^https:\/\/compte\.r2\.cloudflarestorage\.com\/album\/photos\/a\/vignette\?/,
    );
    const europe = creerStockageDepuisEnv({
      ...env,
      LONLONBENU_R2_ADRESSE: 'https://compte.eu.r2.cloudflarestorage.com/album',
    });
    expect(europe!.lienLecture('a', 'vignette')).toMatch(
      /^https:\/\/compte\.eu\.r2\.cloudflarestorage\.com\/album\/photos\/a/,
    );
  });
});
