/** Masquer une confidence chez soi : l'autre la garde, et n'en apprend rien. */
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

const SCELLE = 'm1.abcdefghijklmnopqrstuvwx.charge-scellee';

async function monterConfidence() {
  const s = await monter();
  const { id } = (
    await s.appel('POST', GAELLE, '/confidences', { type: 'lettre', texte: SCELLE })
  ).json().confidence;
  const masquer = (qui: string, masquee: unknown, cible = id) =>
    s.appel('PUT', qui, `/confidences/${cible}/masquage`, { masquee });
  const voir = async (qui: string) =>
    (await s.appel('GET', qui, '/confidences')).json().confidences[0];
  return { ...s, id, masquer, voir };
}

describe('masquer une confidence', () => {
  it('ne vaut que chez soi, dans les deux sens, et se défait', async () => {
    const s = await monterConfidence();
    for (const [qui, lautre] of [
      [ROCHAMBEAU, GAELLE],
      [GAELLE, ROCHAMBEAU],
    ] as const) {
      const avant = await s.voir(lautre);
      expect((await s.masquer(qui, true)).statusCode).toBe(204);
      expect((await s.masquer(qui, true)).statusCode).toBe(204);
      expect((await s.voir(qui)).masquee).toBe(true);
      // Rien, dans ce que l'autre reçoit, n'a changé.
      expect(await s.voir(lautre)).toEqual(avant);
      await s.masquer(qui, false);
      expect((await s.voir(qui)).masquee).toBeUndefined();
    }
  });

  it('ne notifie personne et n’apparaît pas dans l’export de l’autre', async () => {
    const s = await monterConfidence();
    await s.masquer(ROCHAMBEAU, true);
    expect(await s.depot.notifications.journal(GAELLE)).toHaveLength(0);
    expect(
      JSON.stringify(await s.depot.confidences.parCouple(COUPLE_ID)),
    ).not.toContain('masquee');
  });

  it('refuse un tiers, l’inconnu, un corps invalide et un couple dissocié', async () => {
    const s = await monterConfidence();
    expect((await s.masquer(INTRUS, true)).statusCode).toBe(403);
    expect((await s.masquer(ROCHAMBEAU, true, 'ailleurs')).statusCode).toBe(404);
    expect((await s.masquer(ROCHAMBEAU, 'oui')).statusCode).toBe(400);
    await s.separer();
    expect((await s.masquer(ROCHAMBEAU, true)).statusCode).toBe(410);
  });
});
