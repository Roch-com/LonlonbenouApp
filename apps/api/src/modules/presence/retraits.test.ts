/** Retirer ce qu'on a partagé de soi, et seulement cela. */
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

async function monterPresence() {
  const s = await monter();
  for (const qui of [GAELLE, ROCHAMBEAU]) {
    await s.appel('PUT', qui, '/partages/position', { actif: true });
  }
  const voir = async (qui: string) =>
    (await s.appel('GET', qui, '/presence')).json();
  return { ...s, voir };
}

describe('statut et humeur', () => {
  it('se retirent l’un sans l’autre', async () => {
    const s = await monterPresence();
    await s.appel('PUT', GAELLE, '/presence/statut', {
      code: 'occupe',
      noteScellee: 'n',
    });
    await s.appel('PUT', GAELLE, '/presence/humeur', { code: 'serein' });

    expect((await s.appel('DELETE', GAELLE, '/presence/statut')).statusCode).toBe(
      204,
    );
    const { autre } = await s.voir(ROCHAMBEAU);
    expect(autre).toMatchObject({ sansStatut: true, humeurCode: 'serein' });
    expect(autre.noteScellee).toBeUndefined();
    // Les versions installées lisent `code` sans vérifier : il reste toujours là.
    expect(autre.code).toBe('disponible');

    await s.appel('DELETE', GAELLE, '/presence/humeur');
    expect((await s.voir(ROCHAMBEAU)).autre).toBeUndefined();
    expect((await s.voir(GAELLE)).mien).toBeUndefined();
  });

  it('retirer l’humeur garde le statut', async () => {
    const s = await monterPresence();
    await s.appel('PUT', GAELLE, '/presence/statut', { code: 'occupe' });
    await s.appel('PUT', GAELLE, '/presence/humeur', {
      code: 'serein',
      motScelle: 'm',
    });
    await s.appel('DELETE', GAELLE, '/presence/humeur');
    const { mien } = await s.voir(GAELLE);
    expect(mien.code).toBe('occupe');
    expect(mien.sansStatut).toBeUndefined();
    expect(mien.humeurCode).toBeUndefined();
    expect(mien.motHumeurScelle).toBeUndefined();
  });

  it('une humeur seule ne prête aucun statut, qui peut suivre', async () => {
    const s = await monterPresence();
    await s.appel('PUT', GAELLE, '/presence/humeur', { code: 'serein' });
    expect((await s.voir(GAELLE)).mien.sansStatut).toBe(true);
    await s.appel('PUT', GAELLE, '/presence/statut', { code: 'maison' });
    const { mien } = await s.voir(GAELLE);
    expect(mien).toMatchObject({ code: 'maison', humeurCode: 'serein' });
    expect(mien.sansStatut).toBeUndefined();
  });

  it('ne touche jamais à ceux de l’autre', async () => {
    const s = await monterPresence();
    await s.appel('PUT', GAELLE, '/presence/statut', { code: 'occupe' });
    await s.appel('DELETE', ROCHAMBEAU, '/presence/statut');
    expect((await s.voir(GAELLE)).mien.code).toBe('occupe');
  });
});

describe('check-ins', () => {
  it('chacun supprime les siens', async () => {
    const s = await monterPresence();
    await s.appel('POST', GAELLE, '/presence/check-ins', { lieuScelle: 'l' });
    const { id } = (await s.voir(GAELLE)).checkIns[0];

    const refus = await s.appel('DELETE', ROCHAMBEAU, `/presence/check-ins/${id}`);
    expect(refus.statusCode).toBe(403);
    expect(refus.json().motif).toBe('pas_lauteur');
    expect(
      (await s.appel('DELETE', GAELLE, `/presence/check-ins/${id}`)).statusCode,
    ).toBe(204);
    expect((await s.voir(ROCHAMBEAU)).checkIns).toHaveLength(0);
  });
});

it('refuse un tiers, l’inconnu et un couple dissocié', async () => {
  const s = await monterPresence();
  const chemins = ['statut', 'humeur', 'check-ins/ailleurs'];
  const codes = async (qui: string) =>
    Promise.all(
      chemins.map(
        async (c) => (await s.appel('DELETE', qui, `/presence/${c}`)).statusCode,
      ),
    );
  expect(await codes(INTRUS)).toEqual([403, 403, 403]);
  expect(await codes(GAELLE)).toEqual([204, 204, 404]);
  await s.separer();
  expect(await codes(GAELLE)).toEqual([410, 410, 410]);
});
