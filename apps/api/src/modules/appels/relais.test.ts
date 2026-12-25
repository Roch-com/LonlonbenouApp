/** Le relais des appels : à deux, jamais à un tiers, et sans jamais bloquer. */
import { describe, expect, it, vi } from 'vitest';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';
import {
  creerRelaisCloudflare,
  creerRelaisDepuisEnv,
  type RelaisAppels,
} from './relais.ts';

const SERVEURS = [
  { urls: ['stun:stun.cloudflare.com:3478'] },
  { urls: ['turn:turn.cloudflare.com:3478'], username: 'u', credential: 'c' },
];

const repond = (statut: number, corps: unknown = {}) =>
  vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify(corps), { status: statut }),
  );
const relais = (fetch: typeof globalThis.fetch) =>
  creerRelaisCloudflare({
    cleId: 'cle',
    secret: 'secret',
    fetch,
    maintenant: () => new Date('2026-12-25T08:00:00Z'),
  });

describe('demander un accès à Cloudflare', () => {
  it('rend les serveurs et leur échéance, sans dire qui appelle', async () => {
    const fetch = repond(201, { iceServers: SERVEURS });
    expect(await relais(fetch).ouvrirUnAcces()).toEqual({
      serveurs: SERVEURS,
      expireLe: '2026-12-25T20:00:00.000Z',
    });
    const [adresse, options] = fetch.mock.calls[0]!;
    expect(adresse).toBe(
      'https://rtc.live.cloudflare.com/v1/turn/keys/cle/credentials/generate-ice-servers',
    );
    expect(options?.headers).toMatchObject({ authorization: 'Bearer secret' });
    expect(JSON.parse(String(options?.body))).toEqual({ ttl: 43_200 });
  });

  it('nomme ce qui ne va pas', async () => {
    expect(await relais(repond(201)).verifier()).toBe('ok');
    expect(await relais(repond(401)).verifier()).toBe('acces_refuse');
    expect(await relais(repond(404)).verifier()).toBe('cle_introuvable');
    expect(await relais(repond(503)).verifier()).toBe('injoignable');
    const muet = vi.fn<typeof fetch>().mockRejectedValue(new Error('coupé'));
    expect(await relais(muet).verifier()).toBe('injoignable');
  });

  it('ne s’ouvre qu’avec ses deux valeurs', () => {
    expect(creerRelaisDepuisEnv({ LONLONBENU_TURN_CLE_ID: 'cle' })).toBeUndefined();
    expect(
      creerRelaisDepuisEnv({
        LONLONBENU_TURN_CLE_ID: ' cle ',
        LONLONBENU_TURN_SECRET: 'secret',
      }),
    ).toBeDefined();
  });
});

describe('la route des téléphones', () => {
  const ouvert: RelaisAppels = {
    ouvrirUnAcces: async () => ({ serveurs: SERVEURS, expireLe: 'demain' }),
    verifier: async () => 'ok',
  };
  const lire = async (qui: string | undefined, relaisAppels?: RelaisAppels) => {
    const { app } = await monterServeur(relaisAppels ? { relaisAppels } : {});
    return app.inject({
      method: 'GET',
      url: `/couples/${COUPLE_ID}/appels/relais`,
      ...(qui ? { headers: entete(qui) } : {}),
    });
  };

  it('donne le même accès aux deux', async () => {
    for (const qui of [ROCHAMBEAU, GAELLE]) {
      expect((await lire(qui, ouvert)).json()).toEqual({
        serveurs: SERVEURS,
        expireLe: 'demain',
      });
    }
  });

  it('ne donne rien à un tiers ni à un inconnu', async () => {
    expect((await lire(INTRUS, ouvert)).statusCode).toBe(403);
    expect((await lire(undefined, ouvert)).statusCode).toBe(401);
  });

  it('absent ou en panne, l’appel se tente quand même sans lui', async () => {
    const enPanne: RelaisAppels = {
      ouvrirUnAcces: () => Promise.reject(new Error('panne')),
      verifier: async () => 'injoignable',
    };
    for (const etat of [undefined, enPanne]) {
      const reponse = await lire(ROCHAMBEAU, etat);
      expect(reponse.statusCode).toBe(200);
      expect(reponse.json()).toEqual({ serveurs: [] });
    }
  });

  it('/sante/appels dit où il en est', async () => {
    const etat = async (options: object) => {
      const { app } = await monterServeur(options);
      return (await app.inject({ method: 'GET', url: '/sante/appels' })).json();
    };
    expect(await etat({})).toEqual({ relais: 'non_configure' });
    expect(await etat({ relaisAppels: ouvert })).toEqual({ relais: 'ok' });
  });
});
