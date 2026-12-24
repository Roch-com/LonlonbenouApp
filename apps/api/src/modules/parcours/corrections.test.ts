/** Corriger une réponse, abandonner et recommencer un parcours. */
import { PARCOURS } from '@lonlonbenu/shared';
import { describe, expect, it } from 'vitest';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';

type Methode = 'GET' | 'POST' | 'PUT' | 'DELETE';

async function monter() {
  const s = await monterServeur();
  const appel = (method: Methode, qui: string, chemin: string, payload?: object) =>
    s.app.inject({
      method,
      url: `/couples/${COUPLE_ID}${chemin}`,
      headers: entete(qui),
      ...(payload ? { payload } : {}),
    });
  const separer = () => appel('POST', GAELLE, '/dissociation');
  return { ...s, appel, separer };
}

const PARCOURS_ID = 'communication-1';
const [S1, S2] = PARCOURS.find((p) => p.id === PARCOURS_ID)!.seances.map(
  (x) => x.id,
);
const CHEMIN = `/parcours/${PARCOURS_ID}`;

async function monterParcours() {
  const s = await monter();
  await s.appel('POST', GAELLE, `${CHEMIN}/engager`);
  const repondre = (qui: string, texteScelle: string, seance = S1) =>
    s.appel('POST', qui, `${CHEMIN}/seances/${seance}`, { texteScelle });
  const corriger = (qui: string, texteScelle: string, seance = S1) =>
    s.appel('PUT', qui, `${CHEMIN}/seances/${seance}`, { texteScelle });
  const abandonner = (qui: string) => s.appel('DELETE', qui, CHEMIN);
  const voir = async (qui: string) => (await s.appel('GET', qui, CHEMIN)).json();
  return { ...s, repondre, corriger, abandonner, voir };
}

describe('corriger sa réponse', () => {
  it('tant que l’autre n’a pas écrit', async () => {
    const s = await monterParcours();
    await s.repondre(GAELLE, 'm1.a.a');
    const r = await s.corriger(GAELLE, 'm1.b.b');
    expect(r.json().courante.mienne.texteScelle).toBe('m1.b.b');
    expect(r.json().courante.etat).toBe('moi_seul');
  });

  it('plus une fois les deux réponses ouvertes', async () => {
    const s = await monterParcours();
    await s.repondre(GAELLE, 'm1.a.a');
    await s.repondre(ROCHAMBEAU, 'm1.c.c');
    for (const qui of [GAELLE, ROCHAMBEAU]) {
      const r = await s.corriger(qui, 'm1.b.b');
      expect(r.statusCode).toBe(409);
      expect(r.json().motif).toBe('reponses_ouvertes');
    }
  });

  it('refuse sans réponse à soi, sans dévoiler celle de l’autre', async () => {
    const s = await monterParcours();
    await s.repondre(GAELLE, 'm1.a.secret');
    const r = await s.corriger(ROCHAMBEAU, 'm1.b.b');
    expect(r.json()).toEqual({ motif: 'pas_encore_repondu' });
    expect((await s.corriger(GAELLE, 'en clair')).statusCode).toBe(400);
    expect((await s.corriger(GAELLE, 'm1.b.b', S2)).statusCode).toBe(409);
  });
});

describe('abandonner', () => {
  it('seul tant que l’autre n’a rien écrit, puis recommencer à zéro', async () => {
    const s = await monterParcours();
    await s.repondre(GAELLE, 'm1.a.a');
    expect((await s.voir(GAELLE)).abandonLibre).toBe(true);
    expect((await s.abandonner(GAELLE)).json().engage).toBe(false);
    expect((await s.voir(ROCHAMBEAU)).engage).toBe(false);

    const repris = await s.appel('POST', ROCHAMBEAU, `${CHEMIN}/engager`);
    expect(repris.json().courante.etat).toBe('a_faire');
  });

  it('à deux dès que l’autre a écrit', async () => {
    const s = await monterParcours();
    await s.repondre(GAELLE, 'm1.a.secret');
    const r = await s.abandonner(ROCHAMBEAU);
    expect(r.json()).toMatchObject({ engage: true, abandonLibre: false });
    expect(r.json().arret.par).toBe(ROCHAMBEAU);
    expect(r.body).not.toContain('secret');
    // Insister ne vaut pas accord.
    expect((await s.abandonner(ROCHAMBEAU)).json().engage).toBe(true);
    expect((await s.voir(GAELLE)).arret.par).toBe(ROCHAMBEAU);
    expect((await s.abandonner(GAELLE)).json().engage).toBe(false);
  });

  it('poursuivre, ou répondre, fait tomber la proposition', async () => {
    const s = await monterParcours();
    await s.repondre(GAELLE, 'm1.a.a');
    await s.abandonner(ROCHAMBEAU);
    const suite = await s.appel('DELETE', GAELLE, `${CHEMIN}/arret`);
    expect(suite.json().arret).toBeUndefined();
    await s.abandonner(ROCHAMBEAU);
    expect((await s.repondre(ROCHAMBEAU, 'm1.b.b')).json().arret).toBeUndefined();
    expect((await s.voir(GAELLE)).arret).toBeUndefined();
  });

  it('refuse un tiers, un parcours inconnu et un couple dissocié', async () => {
    const s = await monterParcours();
    expect((await s.abandonner(INTRUS)).statusCode).toBe(403);
    expect((await s.corriger(INTRUS, 'm1.a.a')).statusCode).toBe(403);
    expect((await s.appel('DELETE', GAELLE, '/parcours/ailleurs')).statusCode).toBe(
      404,
    );
    await s.separer();
    expect((await s.abandonner(GAELLE)).statusCode).toBe(410);
    expect((await s.corriger(GAELLE, 'm1.a.a')).statusCode).toBe(410);
  });
});
