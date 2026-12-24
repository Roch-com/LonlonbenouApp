/** Retirer sa réponse du jour, sans qu'on puisse lire puis se reprendre. */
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

const JOUR = '2026-09-14';
const ELLE = 'm1.abcdefghijklmnopqrstuvwx.reponse-de-gaelle';
const LUI = 'm1.zyxwvutsrqponmlkjihgfed.reponse-de-rochambeau';

async function monterQuestion() {
  const s = await monter();
  const repondre = (qui: string, texteScelle: string) =>
    s.appel('PUT', qui, '/complicite', { jour: JOUR, texteScelle });
  const retirer = (qui: string, jour = JOUR) =>
    s.appel('DELETE', qui, `/complicite?jour=${jour}`);
  const voir = (qui: string) => s.appel('GET', qui, `/complicite?jour=${JOUR}`);
  return { ...s, repondre, retirer, voir };
}

describe('retirer sa réponse', () => {
  it('tant que personne ne l’a lue', async () => {
    const s = await monterQuestion();
    await s.repondre(GAELLE, ELLE);
    expect((await s.retirer(GAELLE)).json().etat).toBe('personne');
    expect((await s.voir(ROCHAMBEAU)).json().etat).toBe('personne');
  });

  it('ne touche pas à celle de l’autre, ni ne la dévoile', async () => {
    const s = await monterQuestion();
    await s.repondre(GAELLE, ELLE);
    const r = await s.retirer(ROCHAMBEAU);
    expect(r.json().etat).toBe('lui_seul');
    expect(r.body).not.toContain(ELLE);
  });

  it('répondre, lire, retirer : refusé ; corriger reste permis', async () => {
    const s = await monterQuestion();
    await s.repondre(GAELLE, ELLE);
    await s.repondre(ROCHAMBEAU, LUI);
    for (const qui of [GAELLE, ROCHAMBEAU]) {
      const r = await s.retirer(qui);
      expect(r.statusCode).toBe(409);
      expect(r.json().motif).toBe('miroir_ouvert');
    }
    expect(await s.depot.complicite.retirer(COUPLE_ID, JOUR, GAELLE)).toBe(false);
    expect((await s.repondre(GAELLE, LUI)).json().etat).toBe('les_deux');
  });

  it('refuse un tiers, un jour mal formé et un couple dissocié', async () => {
    const s = await monterQuestion();
    expect((await s.retirer(INTRUS)).statusCode).toBe(403);
    expect((await s.retirer(GAELLE, 'hier')).statusCode).toBe(400);
    await s.separer();
    expect((await s.retirer(GAELLE)).statusCode).toBe(410);
  });
});
