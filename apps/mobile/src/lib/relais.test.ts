import { afterEach, describe, expect, it, vi } from 'vitest';
import { creerRelais, SERVEURS_DIRECTS } from './relais';

const T0 = Date.parse('2026-12-25T08:00:00Z');
const TURN = [{ urls: 'turn:relais', username: 'u', credential: 'c' }];
const acces = {
  serveurs: TURN,
  expireLe: new Date(T0 + 12 * 3_600_000).toISOString(),
};

afterEach(() => vi.useRealTimers());

describe('les serveurs d’un appel', () => {
  it('sonner prépare l’accès, décrocher le réutilise', async () => {
    const demander = vi.fn(async () => acces);
    const relais = creerRelais(demander, () => T0);
    relais.preparer('c');
    expect(await relais.serveurs('c')).toEqual(TURN);
    expect(await relais.serveurs('c')).toEqual(TURN);
    expect(demander).toHaveBeenCalledTimes(1);
  });

  it('un accès bientôt expiré se renouvelle, celui d’un autre couple ne sert pas', async () => {
    let heure = T0;
    const demander = vi.fn(async () => acces);
    const relais = creerRelais(demander, () => heure);
    await relais.serveurs('c');
    heure = T0 + 10 * 3_600_000;
    await relais.serveurs('c');
    await relais.serveurs('autre');
    expect(demander).toHaveBeenCalledTimes(3);
  });

  it('serveur en panne ou relais fermé : liaison directe, et on redemandera', async () => {
    const demander = vi
      .fn()
      .mockRejectedValueOnce(new Error('panne'))
      .mockResolvedValueOnce({ serveurs: [] })
      .mockResolvedValue(acces);
    const relais = creerRelais(demander, () => T0);
    expect(await relais.serveurs('c')).toEqual(SERVEURS_DIRECTS);
    expect(await relais.serveurs('c')).toEqual(SERVEURS_DIRECTS);
    expect(await relais.serveurs('c')).toEqual(TURN);
  });

  it('un serveur muet ne retient pas l’appel', async () => {
    vi.useFakeTimers();
    const relais = creerRelais(() => new Promise(() => undefined));
    const reponse = relais.serveurs('c');
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await reponse).toEqual(SERVEURS_DIRECTS);
  });
});
