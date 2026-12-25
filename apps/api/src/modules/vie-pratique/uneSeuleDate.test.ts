/** Pôle ③ — corriger ou supprimer une seule date d'un événement qui revient. */
import { describe, expect, it } from 'vitest';
import type { Evenement } from '@lonlonbenu/shared';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';

type Serveur = Awaited<ReturnType<typeof monterServeur>>;

const DINER = {
  titre: 'Dîner du vendredi',
  categorie: 'a_deux',
  debut: '2027-01-01T19:00:00.000Z',
  journeeEntiere: false,
  rappelHeures: 24,
  repetition: 'semaine',
};

const appel = (
  { app }: Serveur,
  qui: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  chemin = '',
  payload?: object,
) =>
  app.inject({
    method,
    url: `/couples/${COUPLE_ID}/vie-pratique${chemin}`,
    headers: entete(qui),
    ...(payload ? { payload } : {}),
  });

const evenements = async (s: Serveur): Promise<Evenement[]> =>
  (await appel(s, GAELLE, 'GET')).json().evenements;

async function avecSerie() {
  const s = await monterServeur();
  const r = await appel(s, GAELLE, 'POST', '/evenements', DINER);
  return { s, id: r.json().evenement.id as string };
}

describe('une seule date d’une série', () => {
  it('se supprime sans toucher aux autres, par l’un ou l’autre', async () => {
    const { s, id } = await avecSerie();
    for (const [qui, jour] of [
      [GAELLE, '2027-01-15'],
      [ROCHAMBEAU, '2027-01-08'],
    ] as const) {
      const r = await appel(s, qui, 'DELETE', `/evenements/${id}/dates/${jour}`);
      expect(r.statusCode).toBe(204);
    }
    const [serie, ...autres] = await evenements(s);
    expect(autres).toEqual([]);
    expect(serie).toMatchObject({
      id,
      repetition: 'semaine',
      debut: DINER.debut,
      datesRetirees: ['2027-01-08', '2027-01-15'],
    });
  });

  it('se corrige en devenant un événement à part, qui ne revient pas', async () => {
    const { s, id } = await avecSerie();
    const r = await appel(
      s,
      ROCHAMBEAU,
      'POST',
      `/evenements/${id}/dates/2027-01-15`,
      // La répétition envoyée par erreur ne doit pas créer une seconde série.
      { ...DINER, titre: 'Dîner chez Marta', debut: '2027-01-16T20:00:00.000Z' },
    );
    expect(r.statusCode).toBe(201);
    const liste = await evenements(s);
    expect(liste).toHaveLength(2);
    expect(liste.find((e) => e.id === id)).toMatchObject({
      titre: DINER.titre,
      datesRetirees: ['2027-01-15'],
    });
    const detache = liste.find((e) => e.id !== id)!;
    expect(detache).toMatchObject({
      titre: 'Dîner chez Marta',
      debut: '2027-01-16T20:00:00.000Z',
      rappelHeures: 24,
      creePar: ROCHAMBEAU,
      visibilite: 'couple',
    });
    expect(detache.repetition).toBeUndefined();
  });

  it('ne se corrige pas deux fois, et ne laisse rien derrière un refus', async () => {
    const { s, id } = await avecSerie();
    const chemin = `/evenements/${id}/dates/2027-01-15`;
    await appel(s, GAELLE, 'DELETE', chemin);
    expect((await appel(s, ROCHAMBEAU, 'POST', chemin, DINER)).statusCode).toBe(
      404,
    );
    expect((await appel(s, ROCHAMBEAU, 'DELETE', chemin)).statusCode).toBe(404);
    expect(await evenements(s)).toHaveLength(1);
  });

  it('refuse un autre jour, une date illisible, un inconnu', async () => {
    const { s, id } = await avecSerie();
    const statut = async (qui: string, chemin: string, corps?: object) =>
      (await appel(s, qui, corps ? 'POST' : 'DELETE', chemin, corps)).statusCode;
    expect(await statut(GAELLE, `/evenements/${id}/dates/2027-01-16`)).toBe(404);
    expect(await statut(GAELLE, `/evenements/${id}/dates/demain`, DINER)).toBe(400);
    expect(await statut(GAELLE, '/evenements/autre/dates/2027-01-15')).toBe(404);
    expect(await statut(INTRUS, `/evenements/${id}/dates/2027-01-15`)).toBe(403);
    expect((await evenements(s))[0]!.datesRetirees).toBeUndefined();
  });

  it('ne réapparaît pas quand on corrige toute la série', async () => {
    const { s, id } = await avecSerie();
    await appel(s, GAELLE, 'DELETE', `/evenements/${id}/dates/2027-01-15`);
    await appel(s, GAELLE, 'PUT', `/evenements/${id}`, {
      ...DINER,
      titre: 'Resto',
    });
    expect((await evenements(s))[0]).toMatchObject({
      titre: 'Resto',
      datesRetirees: ['2027-01-15'],
    });
    // Le samedi, la série n'y passe plus : la date retirée n'a plus de sens.
    await appel(s, GAELLE, 'PUT', `/evenements/${id}`, {
      ...DINER,
      debut: '2027-01-02T19:00:00.000Z',
    });
    expect((await evenements(s))[0]!.datesRetirees).toBeUndefined();
  });
});
