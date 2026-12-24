/**
 * Corriger et retirer un axe. Ce qui compte : aucun enchaînement ne doit laisser
 * l'un lire l'autre sans rester lisible à son tour.
 */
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

async function monterAxe() {
  const s = await monter();
  const { id } = (
    await s.appel('POST', GAELLE, '/axes', {
      theme: 'communication',
      titre: 'Se parler',
      importance: 'douce',
    })
  ).json().axe;
  const chemin = `/axes/${id}`;
  const deposer = (qui: string, ressenti: string) =>
    s.appel('POST', qui, `${chemin}/contribution`, { ressenti, besoin: '' });
  const voir = async (qui: string) =>
    (await s.appel('GET', qui, '/axes'))
      .json()
      .axes.find((a: { id: string }) => a.id === id);
  return { ...s, chemin, deposer, voir };
}

describe('corriger un axe', () => {
  it('titre et thème par les deux, sans toucher aux parts', async () => {
    const s = await monterAxe();
    await s.deposer(GAELLE, 'part de Gaëlle');
    const r = await s.appel('PUT', ROCHAMBEAU, s.chemin, {
      titre: ' Se parler plus tôt ',
      theme: 'quotidien',
    });
    expect(r.statusCode).toBe(200);
    expect(r.body).not.toContain('part de Gaëlle');

    const vu = await s.voir(GAELLE);
    expect(vu).toMatchObject({
      titre: 'Se parler plus tôt',
      theme: 'quotidien',
      importance: 'douce',
    });
    expect(vu.contributions).toHaveLength(1);
  });

  it('l’importance seulement par qui l’a ouvert', async () => {
    const s = await monterAxe();
    const refus = await s.appel('PUT', ROCHAMBEAU, s.chemin, {
      importance: 'forte',
    });
    expect(refus.statusCode).toBe(403);
    expect(refus.json().motif).toBe('pas_lauteur');
    await s.appel('PUT', GAELLE, s.chemin, { importance: 'forte' });
    expect((await s.voir(ROCHAMBEAU)).importance).toBe('forte');
  });

  it('refuse un titre vide, un thème ou une importance inventés', async () => {
    const s = await monterAxe();
    for (const corps of [
      { titre: '  ' },
      { theme: 'x' },
      { importance: 'x' },
      { titre: 3 },
    ]) {
      expect((await s.appel('PUT', GAELLE, s.chemin, corps)).statusCode).toBe(400);
    }
  });
});

describe('retirer sa part', () => {
  it('tant que l’autre n’a pas écrit', async () => {
    const s = await monterAxe();
    await s.deposer(GAELLE, 'trop vite');
    const r = await s.appel('DELETE', GAELLE, `${s.chemin}/contribution`);
    expect(r.json().axe.etat).toBe('vierge');
    expect((await s.voir(ROCHAMBEAU)).lautreAContribue).toBe(false);
  });

  it('ne retire jamais celle de l’autre, ni ne la dévoile', async () => {
    const s = await monterAxe();
    await s.deposer(GAELLE, 'part de Gaëlle');
    const r = await s.appel('DELETE', ROCHAMBEAU, `${s.chemin}/contribution`);
    expect(r.body).not.toContain('part de Gaëlle');
    expect((await s.voir(GAELLE)).contributions).toHaveLength(1);
  });

  it('déposer, lire, retirer : refusé dans les deux sens, corriger reste permis', async () => {
    const s = await monterAxe();
    await s.deposer(GAELLE, 'part de Gaëlle');
    await s.deposer(ROCHAMBEAU, 'part de Rochambeau');
    for (const qui of [GAELLE, ROCHAMBEAU]) {
      const r = await s.appel('DELETE', qui, `${s.chemin}/contribution`);
      expect(r.statusCode).toBe(409);
      expect(r.json().motif).toBe('miroir_ouvert');
      expect((await s.voir(qui)).contributions).toHaveLength(2);
    }
    expect((await s.deposer(GAELLE, 'mieux dit')).statusCode).toBe(200);
    expect(JSON.stringify(await s.voir(ROCHAMBEAU))).toContain('mieux dit');
  });

  it('une part vide n’ouvre pas celle de l’autre', async () => {
    const s = await monterAxe();
    await s.deposer(GAELLE, 'part de Gaëlle');
    const r = await s.deposer(ROCHAMBEAU, '   ');
    expect(r.statusCode).toBe(400);
    expect(r.json().motif).toBe('part_vide');
    expect(JSON.stringify(await s.voir(ROCHAMBEAU))).not.toContain(
      'part de Gaëlle',
    );
  });

  it('le dépôt refuse aussi, si l’autre écrit entre-temps', async () => {
    const s = await monterAxe();
    await s.deposer(GAELLE, 'a');
    await s.deposer(ROCHAMBEAU, 'b');
    const id = s.chemin.split('/').at(-1)!;
    expect(await s.depot.axes.retirerContribution(COUPLE_ID, id, GAELLE)).toBe(
      false,
    );
  });
});

describe('supprimer un axe', () => {
  it('seul, tant que l’autre n’y a rien laissé', async () => {
    const s = await monterAxe();
    await s.deposer(GAELLE, 'ma part');
    const r = await s.appel('DELETE', GAELLE, s.chemin);
    expect(r.json()).toEqual({ axe: null });
    expect(await s.voir(ROCHAMBEAU)).toBeUndefined();
  });

  it('qui ne l’a pas ouvert propose, l’autre accepte', async () => {
    const s = await monterAxe();
    const r = await s.appel('DELETE', ROCHAMBEAU, s.chemin);
    expect(r.json().axe.suppression.par).toBe(ROCHAMBEAU);
    expect((await s.voir(GAELLE)).suppression.par).toBe(ROCHAMBEAU);
    expect((await s.appel('DELETE', GAELLE, s.chemin)).json()).toEqual({
      axe: null,
    });
  });

  it('proposer deux fois ne vaut pas accord', async () => {
    const s = await monterAxe();
    await s.deposer(ROCHAMBEAU, 'ses mots');
    await s.appel('DELETE', GAELLE, s.chemin);
    const r = await s.appel('DELETE', GAELLE, s.chemin);
    expect(r.json().axe).not.toBeNull();
    // Et proposer ne dévoile pas la part encore couverte.
    expect(r.body).not.toContain('ses mots');
    expect(await s.voir(ROCHAMBEAU)).toBeDefined();
  });

  it('un progrès reconnu demande aussi l’accord', async () => {
    const s = await monterAxe();
    await s.appel('POST', ROCHAMBEAU, `${s.chemin}/progres`);
    expect((await s.appel('DELETE', GAELLE, s.chemin)).json().axe).not.toBeNull();
  });

  it('garder l’axe, ou y écrire, fait tomber la proposition', async () => {
    const s = await monterAxe();
    await s.appel('DELETE', ROCHAMBEAU, s.chemin);
    await s.appel('DELETE', GAELLE, `${s.chemin}/suppression`);
    expect((await s.voir(ROCHAMBEAU)).suppression).toBeUndefined();

    await s.appel('DELETE', ROCHAMBEAU, s.chemin);
    await s.deposer(GAELLE, 'je préfère en parler');
    expect((await s.voir(ROCHAMBEAU)).suppression).toBeUndefined();
  });

  it('ne notifie personne', async () => {
    const s = await monterAxe();
    const avant = (await s.depot.notifications.journal(GAELLE)).length;
    await s.appel('DELETE', ROCHAMBEAU, s.chemin);
    expect(await s.depot.notifications.journal(GAELLE)).toHaveLength(avant);
  });
});

it('refuse un tiers, un axe inconnu et un couple dissocié', async () => {
  const s = await monterAxe();
  const gestes = (qui: string, chemin: string) => [
    s.appel('PUT', qui, chemin, { titre: 'x' }),
    s.appel('DELETE', qui, chemin),
    s.appel('DELETE', qui, `${chemin}/suppression`),
    s.appel('DELETE', qui, `${chemin}/contribution`),
  ];
  const codes = async (g: ReturnType<typeof gestes>) =>
    (await Promise.all(g)).map((r) => r.statusCode);
  expect(await codes(gestes(INTRUS, s.chemin))).toEqual([403, 403, 403, 403]);
  expect(await codes(gestes(GAELLE, '/axes/ailleurs'))).toEqual([
    404, 404, 404, 404,
  ]);
  await s.separer();
  expect(await codes(gestes(GAELLE, s.chemin))).toEqual([410, 410, 410, 410]);
});
