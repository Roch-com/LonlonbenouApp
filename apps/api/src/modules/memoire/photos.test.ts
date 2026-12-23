/** Pôle ⑤ — les photos suivent la règle de l'album : à deux, ou à personne. */
import { describe, expect, it } from 'vitest';
import { POIDS_MAX_PHOTO } from '@lonlonbenu/shared';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';
import type { StockagePhotos } from './stockagePhotos.ts';

const SCELLE = 'm1.abcdefghijklmnopqrstuvwx.contenu-scelle';

function stockageFactice() {
  const etat = { enPanne: false, detruites: [] as string[] };
  const stockage: StockagePhotos = {
    lienDepot: (id, taille, octets) => `depot:${id}/${taille}/${octets}`,
    lienLecture: (id, taille) => `lecture:${id}/${taille}`,
    async detruire(id) {
      if (etat.enPanne) throw new Error('Cloudflare ne répond pas');
      etat.detruites.push(id);
    },
    verifier: async () => 'ok',
  };
  return { stockage, etat };
}

async function monter(avecStockage = true) {
  const { stockage, etat } = stockageFactice();
  const s = await monterServeur(avecStockage ? { stockagePhotos: stockage } : {});
  const requete = (
    method: 'GET' | 'POST' | 'DELETE',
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
  const annoncer = (qui: string, poids: object = { pleine: 9000, vignette: 900 }) =>
    requete('POST', qui, '/photos', poids);
  const garder = (qui: string, photos: unknown) =>
    requete('POST', qui, '/souvenirs', {
      sorte: 'moment',
      jour: '2026-02-14',
      contenuScelle: SCELLE,
      photos,
    });
  const souvenirs = async (qui: string) =>
    (await requete('GET', qui, '/souvenirs')).json();
  return { ...s, etat, requete, annoncer, garder, souvenirs };
}

describe('déposer', () => {
  it('rend deux adresses, puis montre les photos aux deux, dans l’ordre', async () => {
    const s = await monter();
    const un = (await s.annoncer(GAELLE)).json();
    const deux = (await s.annoncer(GAELLE)).json();
    expect(un.envoi).toEqual({
      pleine: `depot:${un.id}/pleine/9000`,
      vignette: `depot:${un.id}/vignette/900`,
    });

    expect((await s.garder(GAELLE, [deux.id, un.id])).statusCode).toBe(201);

    for (const qui of [GAELLE, ROCHAMBEAU]) {
      const lu = await s.souvenirs(qui);
      expect(lu.photosPossibles).toBe(true);
      expect(lu.souvenirs[0].photos).toEqual([deux.id, un.id]);
      const liens = await s.requete(
        'GET',
        qui,
        `/photos?taille=vignette&ids=${un.id}`,
      );
      expect(liens.json().liens).toEqual({ [un.id]: `lecture:${un.id}/vignette` });
    }
  });

  it('refuse une photo trop lourde ou un poids absurde', async () => {
    const s = await monter();
    const lourde = { pleine: POIDS_MAX_PHOTO.pleine + 1, vignette: 900 };
    expect((await s.annoncer(GAELLE, lourde)).statusCode).toBe(413);
    for (const poids of [
      {},
      { pleine: -1, vignette: 9 },
      { pleine: '9', vignette: 9 },
    ]) {
      expect((await s.annoncer(GAELLE, poids)).statusCode).toBe(400);
    }
  });

  it('refuse les photos de l’autre, déjà prises, en double ou inventées', async () => {
    const s = await monter();
    const { id } = (await s.annoncer(GAELLE)).json();
    expect((await s.garder(ROCHAMBEAU, [id])).statusCode).toBe(400);
    expect((await s.garder(GAELLE, [id, id])).statusCode).toBe(400);
    expect((await s.garder(GAELLE, ['inventee'])).statusCode).toBe(400);
    expect((await s.garder(GAELLE, 'texte')).statusCode).toBe(400);
    expect((await s.garder(GAELLE, [id])).statusCode).toBe(201);
    expect((await s.garder(GAELLE, [id])).statusCode).toBe(400);
  });

  it('ferme la porte à qui n’est pas du couple', async () => {
    const s = await monter();
    expect((await s.annoncer(INTRUS)).statusCode).toBe(403);
    const lien = await s.requete('GET', INTRUS, '/photos?taille=pleine&ids=x');
    expect(lien.statusCode).toBe(403);
  });
});

describe('effacer', () => {
  it('détruit les images quand l’un ou l’autre retire le souvenir', async () => {
    const s = await monter();
    const { id } = (await s.annoncer(GAELLE)).json();
    const cree = (await s.garder(GAELLE, [id])).json().souvenir;

    await s.requete('DELETE', ROCHAMBEAU, `/souvenirs/${cree.id}`);
    await expect.poll(() => s.etat.detruites).toEqual([id]);
    const lien = await s.requete('GET', GAELLE, `/photos?taille=pleine&ids=${id}`);
    expect(lien.json().liens).toEqual({});
  });

  it('recommence tant que l’image a pu survivre', async () => {
    const s = await monter();
    const { id } = (await s.annoncer(GAELLE)).json();
    s.etat.enPanne = true;
    await s.app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/dissociation`,
      headers: entete(GAELLE),
    });
    expect(await s.services.photos.purger()).toBe(0);

    s.etat.enPanne = false;
    await expect.poll(() => s.services.photos.purger()).toBe(1);
    expect(s.etat.detruites).toContain(id);
    expect(await s.services.photos.purger()).toBe(0);
  });

  it('ne garde pas un envoi abandonné, mais laisse le temps de finir', async () => {
    const s = await monter();
    await s.annoncer(GAELLE);
    expect(await s.services.photos.purger()).toBe(0);
    const demain = new Date(Date.now() + 25 * 60 * 60_000);
    expect(await s.services.photos.purger(demain)).toBe(1);
  });
});

describe('sans stockage', () => {
  it('l’album marche, et dit que les photos ne sont pas possibles', async () => {
    const s = await monter(false);
    expect((await s.annoncer(GAELLE)).statusCode).toBe(503);
    expect((await s.garder(GAELLE, undefined)).statusCode).toBe(201);
    expect((await s.souvenirs(GAELLE)).photosPossibles).toBe(false);
    const sante = await s.app.inject({ method: 'GET', url: '/sante/photos' });
    expect(sante.json()).toEqual({ photos: 'non_configurees' });
  });
});
