/**
 * Chaque geste prévient l'autre, et **jamais son auteur**.
 *
 * Rien ne partait pour un message, une confidence ni un SOS : les services
 * n'appelaient pas l'expéditeur, et aucun test ne le demandait.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';
import { PREFERENCES_PAR_DEFAUT } from '@lonlonbenu/shared';

const SCELLE = 'm1.abcdefghijklmnopqrstuvwx.charge-scellee';
type Montage = Awaited<ReturnType<typeof monterServeur>>;

let m: Montage;

// Le montage inscrit un appareil par personne et coupe le silence nocturne.
beforeEach(async () => {
  m = await monterServeur();
});

const poster = (chemin: string, payload: object) =>
  m.app.inject({
    method: 'POST',
    url: `/couples/${COUPLE_ID}${chemin}`,
    headers: entete(GAELLE),
    payload,
  });

const recus = () =>
  m.transport.messages.map((x) => [x.appareil.partenaireId, x.categorie]);

describe('annonces', () => {
  it.each([
    ['un message', '/chat', { enveloppe: SCELLE }, 'message'],
    [
      'une confidence',
      '/confidences',
      { type: 'gratitude', texte: SCELLE },
      'confidence',
    ],
    ['un SOS', '/presence/sos', { messageScelle: SCELLE }, 'sos'],
  ])(
    '%s arrive à l’autre, pas à son auteur',
    async (_, chemin, corps, categorie) => {
      expect((await poster(chemin, corps)).statusCode).toBe(201);
      expect(recus()).toEqual([[ROCHAMBEAU, categorie]]);
    },
  );

  it('n’annonce pas un message programmé, qui n’existe pas encore', async () => {
    const remettreLe = new Date(Date.now() + 3_600_000).toISOString();
    await poster('/chat', { enveloppe: SCELLE, remettreLe });
    expect(recus()).toEqual([]);
  });

  it('n’annonce pas un check-in quand le partage n’est pas actif', async () => {
    await poster('/presence/check-ins', { lieuScelle: SCELLE });
    expect(await m.depot.notifications.journal(ROCHAMBEAU)).toEqual([]);
  });

  it('oublie au réveil les messages déjà lus pendant le silence', async () => {
    await m.depot.notifications.definirPreferences(ROCHAMBEAU, {
      ...PREFERENCES_PAR_DEFAUT,
      silence: { actif: true, debut: '00:00', fin: '23:59' },
    });
    await poster('/chat', { enveloppe: SCELLE });
    const attente = () => m.depot.notifications.enAttente(ROCHAMBEAU);
    expect(await attente()).toHaveLength(1);

    await m.app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/chat/lecture`,
      headers: entete(ROCHAMBEAU),
    });
    expect(await attente()).toEqual([]);
  });

  it('respecte un « jamais » réglé depuis le téléphone', async () => {
    const reglage = await m.app.inject({
      method: 'PUT',
      url: '/notifications/preferences',
      headers: entete(ROCHAMBEAU),
      payload: {
        ...PREFERENCES_PAR_DEFAUT,
        parCategorie: { ...PREFERENCES_PAR_DEFAUT.parCategorie, message: 'jamais' },
        silence: { actif: false, debut: '22:30', fin: '07:30' },
      },
    });
    expect(reglage.statusCode).toBe(204);
    await poster('/chat', { enveloppe: SCELLE });
    expect(recus()).toEqual([]);

    // Le SOS, lui, ne se négocie pas.
    await poster('/presence/sos', { messageScelle: SCELLE });
    expect(recus()).toEqual([[ROCHAMBEAU, 'sos']]);
  });
});
