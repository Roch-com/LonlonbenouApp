/** Corriger un souvenir et ses photos : la mémoire est commune. */
import { describe, expect, it } from 'vitest';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';
import type { StockagePhotos } from './stockagePhotos.ts';

const AVANT = 'm1.abcdefghijklmnopqrstuvwx.avant';
const APRES = 'm1.abcdefghijklmnopqrstuvwx.apres';

async function monter(avecStockage = true) {
  const detruites: string[] = [];
  const stockage: StockagePhotos = {
    lienDepot: (id) => `depot:${id}`,
    lienLecture: (id) => `lecture:${id}`,
    async detruire(id) {
      detruites.push(id);
    },
    verifier: async () => 'ok',
  };
  const s = await monterServeur(avecStockage ? { stockagePhotos: stockage } : {});
  const appel = (
    method: 'GET' | 'POST' | 'PUT',
    qui: string,
    chemin: string,
    payload?: object,
  ) =>
    s.app.inject({
      method,
      url: `/couples/${COUPLE_ID}${chemin}`,
      headers: entete(qui),
      ...(payload ? { payload } : {}),
    });
  const photo = async (qui: string): Promise<string> =>
    (await appel('POST', qui, '/photos', { pleine: 9000, vignette: 900 })).json()
      .id;
  const garder = async (qui: string, photos: string[] = []): Promise<string> =>
    (
      await appel('POST', qui, '/souvenirs', {
        sorte: 'moment',
        jour: '2026-02-14',
        contenuScelle: AVANT,
        photos,
      })
    ).json().souvenir.id;
  const corriger = (qui: string, id: string, corps: object = {}) =>
    appel('PUT', qui, `/souvenirs/${id}`, {
      jour: '2026-02-15',
      contenuScelle: APRES,
      ...corps,
    });
  const voir = async (qui: string) =>
    (await appel('GET', qui, '/souvenirs')).json().souvenirs[0];
  return { ...s, detruites, appel, photo, garder, corriger, voir };
}

describe('corriger un souvenir', () => {
  it('par l’un ou l’autre, sans changer qui l’a posé', async () => {
    const s = await monter();
    const id = await s.garder(GAELLE);
    expect((await s.corriger(ROCHAMBEAU, id)).statusCode).toBe(200);
    expect(await s.voir(GAELLE)).toMatchObject({
      id,
      jour: '2026-02-15',
      contenuScelle: APRES,
      creePar: GAELLE,
    });
  });

  it('ajoute, retire et réordonne les photos ; la retirée est détruite', async () => {
    const s = await monter();
    const [a, b] = [await s.photo(GAELLE), await s.photo(GAELLE)];
    const id = await s.garder(GAELLE, [a, b]);
    const c = await s.photo(ROCHAMBEAU);

    const r = await s.corriger(ROCHAMBEAU, id, { photos: [c, b] });
    expect(r.json().souvenir.photos).toEqual([c, b]);
    await expect.poll(() => s.detruites).toEqual([a]);

    await s.corriger(GAELLE, id, { photos: [] });
    expect((await s.voir(ROCHAMBEAU)).photos).toBeUndefined();
    await expect.poll(() => [...s.detruites].sort()).toEqual([a, b, c].sort());
  });

  it('sans liste de photos, n’y touche pas', async () => {
    const s = await monter();
    const a = await s.photo(GAELLE);
    const id = await s.garder(GAELLE, [a]);
    await s.corriger(GAELLE, id);
    expect((await s.voir(GAELLE)).photos).toEqual([a]);
  });

  it('refuse les photos d’un autre souvenir, de l’autre, ou retirées', async () => {
    const s = await monter();
    const [a, b] = [await s.photo(GAELLE), await s.photo(GAELLE)];
    await s.garder(GAELLE, [a]);
    const id = await s.garder(GAELLE, [b]);
    const libre = await s.photo(ROCHAMBEAU);
    await s.corriger(GAELLE, id, { photos: [] });
    for (const photos of [[a], [libre], [b], ['inventee'], 'texte']) {
      const r = await s.corriger(GAELLE, id, { photos });
      expect(r.statusCode).toBe(400);
      expect(r.json().motif).toBe('photos_invalides');
    }
  });

  it('sans stockage, corrige le reste', async () => {
    const s = await monter(false);
    const id = await s.garder(GAELLE);
    expect((await s.corriger(GAELLE, id, { photos: [] })).statusCode).toBe(200);
  });

  it('refuse le clair, un jour invalide, un tiers, l’inconnu et un couple dissocié', async () => {
    const s = await monter();
    const id = await s.garder(GAELLE);
    const code = async (qui: string, cible: string, corps?: object) =>
      (await s.corriger(qui, cible, corps)).statusCode;
    expect(await code(GAELLE, id, { contenuScelle: 'en clair' })).toBe(400);
    expect(await code(GAELLE, id, { jour: 'hier' })).toBe(400);
    expect(await code(INTRUS, id)).toBe(403);
    expect(await code(GAELLE, 'ailleurs')).toBe(404);
    await s.appel('POST', GAELLE, '/dissociation');
    expect(await code(GAELLE, id)).toBe(410);
  });
});
