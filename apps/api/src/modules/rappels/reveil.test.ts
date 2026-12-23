/** Passer à l'heure exacte, une seule fois, et laisser la base dormir entre-temps. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PREFERENCES_PAR_DEFAUT } from '@lonlonbenu/shared';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';
import { creerReveil, PASSAGE_MAX_MS, remettreCeQuiEstEchu } from './reveil.ts';

describe('la minuterie', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const dans = (ms: number) => new Date(Date.now() + ms);

  it('ne fait rien avant d’être démarrée', async () => {
    const passer = vi.fn(async () => undefined);
    creerReveil(passer).armer(dans(10));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(passer).not.toHaveBeenCalled();
  });

  it('passe au démarrage, puis à l’échéance, et pas entre les deux', async () => {
    const passer = vi.fn(async () => undefined);
    const reveil = creerReveil(passer);
    reveil.demarrer();
    await vi.advanceTimersByTimeAsync(0);
    expect(passer).toHaveBeenCalledTimes(1);

    reveil.armer(dans(30 * 60_000));
    reveil.armer(dans(50 * 60_000));
    await vi.advanceTimersByTimeAsync(29 * 60_000);
    expect(passer).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(passer).toHaveBeenCalledTimes(2);
    reveil.arreter();
  });

  it('repasse de loin en loin sans échéance, et survit à une base en panne', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const passer = vi
      .fn<() => Promise<Date | undefined>>()
      .mockRejectedValueOnce(new Error('base injoignable'))
      .mockResolvedValue(undefined);
    const reveil = creerReveil(passer);
    reveil.demarrer();
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    expect(passer).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(PASSAGE_MAX_MS + 2000);
    expect(passer).toHaveBeenCalledTimes(3);
    reveil.arreter();
  });
});

describe('ce qui est échu', () => {
  const programmer = (
    app: Awaited<ReturnType<typeof monterServeur>>['app'],
    remettreLe: string,
  ) =>
    app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/chat`,
      headers: entete(ROCHAMBEAU),
      payload: { enveloppe: 'm1.abcdefghijklmnopqrstuvwx.capsule', remettreLe },
    });

  it('annonce un message programmé à son heure, à l’autre, une seule fois', async () => {
    const { app, depot, expediteur, transport } = await monterServeur();
    const heure = new Date(Date.now() + 60 * 60_000);
    await programmer(app, heure.toISOString());

    expect(await remettreCeQuiEstEchu(depot, expediteur)).toEqual(heure);
    expect(transport.messages).toHaveLength(0);

    const apres = new Date(heure.getTime() + 1000);
    expect(await remettreCeQuiEstEchu(depot, expediteur, apres)).toBeUndefined();
    await remettreCeQuiEstEchu(depot, expediteur, apres);
    expect(transport.messages).toHaveLength(1);
    expect(transport.messages[0]).toMatchObject({
      categorie: 'message',
      appareil: { partenaireId: GAELLE },
    });
  });

  it('remet à 7 h 30 de chez soi ce que la nuit a retenu', async () => {
    const { depot, expediteur, transport } = await monterServeur();
    await depot.notifications.definirPreferences(GAELLE, {
      ...PREFERENCES_PAR_DEFAUT,
      fuseau: 'Africa/Porto-Novo',
    });
    const nuit = new Date('2026-03-15T23:00:00Z');
    await expediteur.publier(
      [{ destinataireId: GAELLE, categorie: 'message', texte: 'x' }],
      nuit,
    );

    const matin = await remettreCeQuiEstEchu(depot, expediteur, nuit);
    expect(matin?.toISOString()).toBe('2026-03-16T06:30:00.000Z');
    expect(transport.messages).toHaveLength(0);

    await remettreCeQuiEstEchu(depot, expediteur, matin);
    expect(transport.messages[0]?.corps).toBe('Un message vous attend.');
  });

  it('ne réveille personne la nuit pour un appel, ni quand on l’a coupé', async () => {
    const { depot, expediteur, transport } = await monterServeur();
    await depot.notifications.definirPreferences(GAELLE, {
      ...PREFERENCES_PAR_DEFAUT,
      fuseau: 'UTC',
    });
    await expediteur.signalerAppel(GAELLE, new Date('2026-03-15T23:00:00Z'));
    expect(transport.messages).toHaveLength(0);
    await expediteur.signalerAppel(GAELLE, new Date('2026-03-15T12:00:00Z'));
    expect(transport.messages).toHaveLength(1);
  });
});
