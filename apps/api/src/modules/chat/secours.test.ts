/** Pôle ① — changer de téléphone sans perdre ses messages. */
import { describe, expect, it } from 'vitest';
import {
  LONGUEUR_NONCE,
  ouvrirLaPaire,
  paireDepuisAlea,
  scellerLaPaire,
} from '@lonlonbenu/shared';
import { jetonDeTest } from '../../tests/clesDeTest.ts';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';

type App = Awaited<ReturnType<typeof monterServeur>>['app'];
type Entetes = { authorization: string };

const ELLE = paireDepuisAlea(new Uint8Array(32).fill(11));
const LUI = paireDepuisAlea(new Uint8Array(32).fill(22));
const NEUVE = paireDepuisAlea(new Uint8Array(32).fill(33));
const CODE = 'ACDEFGHJKMNPQRSTUVWX';
const ENVELOPPE = scellerLaPaire(
  CODE,
  GAELLE,
  new Uint8Array(LONGUEUR_NONCE).fill(5),
  ELLE,
);

const publier = (app: App, qui: Entetes, clePublique: string, remplacer?: true) =>
  app.inject({
    method: 'PUT',
    url: `/couples/${COUPLE_ID}/chat/cle`,
    headers: qui,
    payload: { clePublique, remplacer },
  });

const cles = async (app: App, qui: Entetes) =>
  (
    await app.inject({
      method: 'GET',
      url: `/couples/${COUPLE_ID}/chat/cles`,
      headers: qui,
    })
  ).json().cles;

const lire = (app: App, qui: string) =>
  app.inject({
    method: 'GET',
    url: `/couples/${COUPLE_ID}/chat/secours`,
    headers: entete(qui),
  });

const deposer = (
  app: App,
  qui: string,
  enveloppe: unknown,
  clePublique = ELLE.clePublique,
) =>
  app.inject({
    method: 'PUT',
    url: `/couples/${COUPLE_ID}/chat/secours`,
    headers: entete(qui),
    payload: { clePublique, enveloppe },
  });

const preparer = async () => {
  const monte = await monterServeur();
  await publier(monte.app, entete(GAELLE), ELLE.clePublique);
  await publier(monte.app, entete(ROCHAMBEAU), LUI.clePublique);
  return monte;
};

describe('un second téléphone', () => {
  it('ne remplace jamais la clé en silence', async () => {
    const { app } = await preparer();
    const refus = await publier(app, entete(GAELLE), NEUVE.clePublique);

    expect(refus.statusCode).toBe(409);
    expect(refus.json().motif).toBe('cle_deja_publiee');
    expect((await cles(app, entete(GAELLE))).mienne).toBe(ELLE.clePublique);
    expect((await cles(app, entete(ROCHAMBEAU))).autre).toBe(ELLE.clePublique);
  });

  it('ne reçoit pas la clé de l’autre tant qu’il n’a pas la sienne', async () => {
    const { app } = await preparer();
    const session = async (id: string) => ({
      authorization: `Bearer ${await jetonDeTest(GAELLE, { session: id })}`,
    });
    const [ancien, nouveau] = [await session('ancien'), await session('nouveau')];

    await publier(app, nouveau, NEUVE.clePublique);
    const vues = await cles(app, nouveau);
    expect(vues.autre).toBeUndefined();
    expect(vues.echangePret).toBe(false);
    // Le premier téléphone, lui, continue comme avant.
    expect((await cles(app, ancien)).echangePret).toBe(true);

    await publier(app, nouveau, ELLE.clePublique);
    expect((await cles(app, nouveau)).autre).toBe(LUI.clePublique);
  });

  it('peut repartir avec une clé neuve, si la personne le demande', async () => {
    const { app } = await preparer();
    await deposer(app, GAELLE, ENVELOPPE);
    const fait = await publier(app, entete(GAELLE), NEUVE.clePublique, true);

    expect(fait.statusCode).toBe(200);
    expect(fait.json().cles.mienne).toBe(NEUVE.clePublique);
    // L'ancienne sauvegarde rendrait une clé qui n'ouvre plus rien.
    expect(fait.json().cles.secoursLe).toBeUndefined();
    expect((await lire(app, GAELLE)).statusCode).toBe(404);
  });

  it('laisse à l’autre de quoi relire ce qui date d’avant', async () => {
    const { app, depot } = await preparer();
    expect(await cles(app, entete(ROCHAMBEAU))).not.toHaveProperty(
      'autresAnciennes',
    );
    await publier(app, entete(GAELLE), NEUVE.clePublique);
    expect(await depot.chat.anciennesCles(GAELLE)).toEqual([]);

    await publier(app, entete(GAELLE), NEUVE.clePublique, true);
    const vues = await cles(app, entete(ROCHAMBEAU));
    expect(vues.autre).toBe(NEUVE.clePublique);
    expect(vues.autresAnciennes).toEqual([ELLE.clePublique]);

    // Revenir à une clé d'avant ne la compte pas deux fois.
    await publier(app, entete(GAELLE), ELLE.clePublique, true);
    expect(await depot.chat.anciennesCles(GAELLE)).toEqual([NEUVE.clePublique]);

    for (let i = 0; i < 25; i++) {
      await depot.chat.definirClePublique(GAELLE, `cle-${i}`, true);
    }
    const gardees = await depot.chat.anciennesCles(GAELLE);
    expect(gardees).toHaveLength(20);
    expect(gardees.at(-1)).toBe('cle-23');

    await depot.chat.effacerClePublique(GAELLE);
    expect(await depot.chat.anciennesCles(GAELLE)).toEqual([]);
  });

  it('garde la sauvegarde quand la même clé est republiée', async () => {
    const { app } = await preparer();
    await deposer(app, GAELLE, ENVELOPPE);
    await publier(app, entete(GAELLE), ELLE.clePublique);
    await publier(app, entete(GAELLE), ELLE.clePublique, true);
    expect((await lire(app, GAELLE)).json().enveloppe).toBe(ENVELOPPE);
  });
});

describe('rendre ses messages à l’autre', () => {
  const RENDUES = 'm1.nonce.scelle';
  const rendre = (
    app: App,
    qui: string,
    cleDeLAutre: string,
    enveloppe = RENDUES,
  ) =>
    app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/chat/cles-rendues`,
      headers: entete(qui),
      payload: { cleDeLAutre, enveloppe },
    });

  it('ne se fait que sur un geste, et arrive à la bonne personne', async () => {
    const { app } = await preparer();
    await publier(app, entete(GAELLE), NEUVE.clePublique, true);
    const avant = await cles(app, entete(GAELLE));
    expect(avant.mienneChangee).toBe(true);
    expect(avant).not.toHaveProperty('rendues');

    const fait = await rendre(app, ROCHAMBEAU, NEUVE.clePublique);
    expect(fait.json().cles.autreRendues).toBe(true);
    expect(fait.json().cles).not.toHaveProperty('rendues');
    expect((await cles(app, entete(GAELLE))).rendues).toBe(RENDUES);
  });

  it('redemande un accord si la clé change encore', async () => {
    const { app, depot } = await preparer();
    await publier(app, entete(GAELLE), NEUVE.clePublique, true);
    // Vérifiée puis remplacée avant l'accord : rien ne part.
    const refus = await rendre(app, ROCHAMBEAU, ELLE.clePublique);
    expect(refus.statusCode).toBe(409);
    expect(refus.json().motif).toBe('cle_autre_changee');

    await rendre(app, ROCHAMBEAU, NEUVE.clePublique);
    await publier(app, entete(GAELLE), 'encore-une', true);
    expect(await depot.chat.clesRendues(GAELLE)).toBeUndefined();
  });

  it('refuse le clair, le trop long et les inconnus', async () => {
    const { app } = await preparer();
    for (const faux of ['en clair', `m1.${'a'.repeat(5000)}`]) {
      const refus = await rendre(app, ROCHAMBEAU, ELLE.clePublique, faux);
      expect(refus.statusCode).toBe(400);
    }
    expect((await rendre(app, INTRUS, ELLE.clePublique)).statusCode).toBe(403);
  });
});

describe('la sauvegarde', () => {
  it('rend à la personne une enveloppe que seul son code ouvre', async () => {
    const { app } = await preparer();
    const depose = await deposer(app, GAELLE, ENVELOPPE);
    expect(depose.json().cles.secoursLe).toBeDefined();
    expect(depose.body).not.toContain(ELLE.cleePrivee);

    const { enveloppe } = (await lire(app, GAELLE)).json();
    expect(ouvrirLaPaire(CODE, GAELLE, enveloppe)).toEqual(ELLE);
  });

  it('reste invisible à l’autre, jusqu’à son existence', async () => {
    const { app } = await preparer();
    await deposer(app, GAELLE, ENVELOPPE);

    expect((await lire(app, ROCHAMBEAU)).statusCode).toBe(404);
    expect(await cles(app, entete(ROCHAMBEAU))).toEqual({
      mienne: LUI.clePublique,
      autre: ELLE.clePublique,
      echangePret: true,
    });
    expect((await lire(app, INTRUS)).statusCode).toBe(403);
    expect((await deposer(app, INTRUS, ENVELOPPE)).statusCode).toBe(403);
  });

  it('refuse le clair, le trop long, et une clé qui n’est plus la bonne', async () => {
    const { app } = await preparer();
    for (const faux of [ELLE.cleePrivee, `lb1.${'a'.repeat(500)}`, '', 12]) {
      expect((await deposer(app, GAELLE, faux)).statusCode).toBe(400);
    }
    expect(
      (await deposer(app, GAELLE, ENVELOPPE, NEUVE.clePublique)).statusCode,
    ).toBe(409);
    expect((await lire(app, GAELLE)).statusCode).toBe(404);
  });

  it('s’oublie sur demande, et part avec la séparation', async () => {
    const { app, depot } = await preparer();
    await deposer(app, GAELLE, ENVELOPPE);
    await deposer(app, GAELLE, null);
    expect((await lire(app, GAELLE)).statusCode).toBe(404);

    await deposer(app, GAELLE, ENVELOPPE);
    await app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/dissociation`,
      headers: entete(ROCHAMBEAU),
    });
    for (const qui of [GAELLE, ROCHAMBEAU]) {
      expect(await depot.chat.clePublique(qui)).toBeUndefined();
      expect(await depot.chat.secours(qui)).toBeUndefined();
    }
  });
});
