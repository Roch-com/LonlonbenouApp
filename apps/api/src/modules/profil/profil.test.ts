/**
 * Le profil de chacun.
 *
 * Trois choses comptent : les deux lisent exactement la même chose, personne
 * n'écrit que le sien, et un portrait retiré n'existe plus nulle part.
 */
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { POIDS_MAX_PORTRAIT } from '@lonlonbenu/shared';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  jetonPour,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';

type App = Awaited<ReturnType<typeof monterServeur>>['app'];

const PORTRAIT = 'm1.bm9uY2U.portrait-scelle';
const racine = `/couples/${COUPLE_ID}/profils`;

const lire = (app: App, qui: string) =>
  app.inject({ method: 'GET', url: racine, headers: entete(qui) });
const photoDe = (app: App, qui: string, deQui: string) =>
  app.inject({
    method: 'GET',
    url: `${racine}/${deQui}/photo`,
    headers: entete(qui),
  });
const modifier = (app: App, qui: string, payload: object) =>
  app.inject({
    method: 'PUT',
    url: `${racine}/moi`,
    headers: entete(qui),
    payload,
  });
const poser = (app: App, qui: string, photoScellee: unknown = PORTRAIT) =>
  app.inject({
    method: 'PUT',
    url: `${racine}/moi/photo`,
    headers: entete(qui),
    payload: { photoScellee },
  });
const retirer = (app: App, qui: string) =>
  app.inject({
    method: 'DELETE',
    url: `${racine}/moi/photo`,
    headers: entete(qui),
  });
const dissocier = (app: App, qui: string) =>
  app.inject({
    method: 'POST',
    url: `/couples/${COUPLE_ID}/dissociation`,
    headers: entete(qui),
  });

interface Profil {
  partenaireId: string;
  prenom: string;
  initiales: string;
  photoVersion?: string;
  anniversaireScelle?: string;
  motScelle?: string;
}
const profilDe = async (app: App, qui: string, deQui: string) =>
  ((await lire(app, qui)).json().profils as Profil[]).find(
    (p) => p.partenaireId === deQui,
  )!;

describe('lecture', () => {
  it('rend la même chose aux deux', async () => {
    const { app } = await monterServeur();
    await poser(app, ROCHAMBEAU);
    await modifier(app, ROCHAMBEAU, {
      anniversaireScelle: 'm1.a.date',
      motScelle: 'm1.a.mot',
    });

    const vuParLui = (await lire(app, ROCHAMBEAU)).json();
    const vuParElle = (await lire(app, GAELLE)).json();
    expect(vuParElle).toEqual(vuParLui);
    expect(vuParElle.profils).toHaveLength(2);
    expect((await photoDe(app, GAELLE, ROCHAMBEAU)).json()).toEqual(
      (await photoDe(app, ROCHAMBEAU, ROCHAMBEAU)).json(),
    );
  });

  it('ne joint pas le portrait à la liste, seulement sa version', async () => {
    const { app } = await monterServeur();
    const { version } = (await poser(app, ROCHAMBEAU)).json();

    expect((await lire(app, GAELLE)).body).not.toContain(PORTRAIT);
    expect((await profilDe(app, GAELLE, ROCHAMBEAU)).photoVersion).toBe(version);
    expect((await photoDe(app, GAELLE, ROCHAMBEAU)).json()).toEqual({
      version,
      photoScellee: PORTRAIT,
    });
  });

  it('refuse qui n’est pas du couple, ou pas identifié', async () => {
    const { app } = await monterServeur();
    await poser(app, ROCHAMBEAU);

    expect((await lire(app, INTRUS)).statusCode).toBe(403);
    expect((await photoDe(app, INTRUS, ROCHAMBEAU)).statusCode).toBe(403);
    expect((await poser(app, INTRUS)).statusCode).toBe(403);
    expect((await modifier(app, INTRUS, { prenom: 'X' })).statusCode).toBe(403);
    expect((await retirer(app, INTRUS)).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: racine })).statusCode).toBe(401);
  });
});

describe('écriture', () => {
  it('ne touche que son propre profil', async () => {
    const { app } = await monterServeur();
    await poser(app, GAELLE);
    const avant = await profilDe(app, GAELLE, GAELLE);

    await modifier(app, ROCHAMBEAU, { prenom: 'Roch', motScelle: 'm1.a.mot' });
    await poser(app, ROCHAMBEAU);
    await retirer(app, ROCHAMBEAU);

    expect(await profilDe(app, GAELLE, GAELLE)).toEqual(avant);
    // Et il n'existe aucune adresse pour écrire celui de l'autre.
    for (const suite of ['', '/photo']) {
      const essai = await app.inject({
        method: 'PUT',
        url: `${racine}/${GAELLE}${suite}`,
        headers: entete(ROCHAMBEAU),
        payload: { prenom: 'X', photoScellee: PORTRAIT },
      });
      expect(essai.statusCode).toBe(404);
    }
  });

  it('change le prénom et son initiale, jusque dans /moi', async () => {
    const { app } = await monterServeur();
    expect(
      (await modifier(app, GAELLE, { prenom: '  élodie  Marie ' })).statusCode,
    ).toBe(204);

    const moi = await app.inject({
      method: 'GET',
      url: '/moi',
      headers: entete(ROCHAMBEAU),
    });
    expect(moi.json().partenaires).toEqual([
      { id: ROCHAMBEAU, prenom: 'Rochambeau', initiales: 'R' },
      { id: GAELLE, prenom: 'élodie Marie', initiales: 'É' },
    ]);
  });

  it('refuse un prénom vide', async () => {
    const { app } = await monterServeur();
    const refus = await modifier(app, GAELLE, { prenom: '   ' });
    expect(refus.statusCode).toBe(400);
    expect(refus.json().motif).toBe('prenom_vide');
  });

  it('laisse intact ce qui n’est pas envoyé, et efface ce qui est nul', async () => {
    const { app } = await monterServeur();
    await poser(app, ROCHAMBEAU);
    await modifier(app, ROCHAMBEAU, {
      anniversaireScelle: 'm1.a.date',
      motScelle: 'm1.a.mot',
    });
    await modifier(app, ROCHAMBEAU, { motScelle: null });

    const profil = await profilDe(app, ROCHAMBEAU, ROCHAMBEAU);
    expect(profil.anniversaireScelle).toBe('m1.a.date');
    expect(profil.motScelle).toBeUndefined();
    expect(profil.photoVersion).toBeDefined();
  });

  it('refuse ce qui arrive en clair', async () => {
    const { app } = await monterServeur();
    expect((await poser(app, ROCHAMBEAU, 'data:image/jpeg;…')).statusCode).toBe(
      400,
    );
    expect((await poser(app, ROCHAMBEAU, 12)).statusCode).toBe(400);
    expect(
      (await modifier(app, ROCHAMBEAU, { anniversaireScelle: '1990-05-01' }))
        .statusCode,
    ).toBe(400);
    expect((await modifier(app, ROCHAMBEAU, { motScelle: 3 })).statusCode).toBe(
      400,
    );
  });

  it('plafonne le poids', async () => {
    const { app } = await monterServeur();
    const juste = `m1.${'a'.repeat(POIDS_MAX_PORTRAIT - 3)}`;
    expect((await poser(app, ROCHAMBEAU, juste)).statusCode).toBe(200);
    expect((await poser(app, ROCHAMBEAU, `${juste}a`)).statusCode).toBe(413);
    expect(
      (await modifier(app, ROCHAMBEAU, { motScelle: `m1.${'a'.repeat(2_000)}` }))
        .statusCode,
    ).toBe(400);
  });

  it('change de version à chaque portrait', async () => {
    const { app } = await monterServeur();
    const un = (await poser(app, ROCHAMBEAU)).json().version;
    const deux = (await poser(app, ROCHAMBEAU)).json().version;
    expect(deux).not.toBe(un);
  });
});

describe('suppression', () => {
  it('détruit le portrait, et lui seul', async () => {
    const { app, depot } = await monterServeur();
    await poser(app, ROCHAMBEAU);
    await modifier(app, ROCHAMBEAU, { motScelle: 'm1.a.mot' });

    expect((await retirer(app, ROCHAMBEAU)).statusCode).toBe(204);
    expect((await photoDe(app, GAELLE, ROCHAMBEAU)).statusCode).toBe(404);
    expect(await depot.profils.photo(COUPLE_ID, ROCHAMBEAU)).toBeUndefined();
    const profil = await profilDe(app, GAELLE, ROCHAMBEAU);
    expect(profil.photoVersion).toBeUndefined();
    expect(profil.motScelle).toBe('m1.a.mot');
    // Retirer ce qui n'est plus là ne gêne personne.
    expect((await retirer(app, ROCHAMBEAU)).statusCode).toBe(204);
  });

  it('la dissociation détruit les deux profils et ferme l’accès', async () => {
    const { app, depot } = await monterServeur();
    await poser(app, ROCHAMBEAU);
    await poser(app, GAELLE);
    await dissocier(app, ROCHAMBEAU);

    expect(await depot.profils.parCouple(COUPLE_ID)).toEqual([]);
    for (const qui of [ROCHAMBEAU, GAELLE]) {
      expect(await depot.profils.photo(COUPLE_ID, qui)).toBeUndefined();
      expect((await lire(app, qui)).statusCode).toBe(410);
      expect((await photoDe(app, qui, qui)).statusCode).toBe(410);
      expect((await poser(app, qui)).statusCode).toBe(410);
      expect((await modifier(app, qui, { prenom: 'X' })).statusCode).toBe(410);
      expect((await retirer(app, qui)).statusCode).toBe(410);
    }
  });

  it('la suppression d’un compte aussi', async () => {
    const { app, depot } = await monterServeur();
    await poser(app, ROCHAMBEAU);
    await poser(app, GAELLE);
    await app.inject({
      method: 'DELETE',
      url: '/moi',
      headers: entete(GAELLE),
      payload: { confirmation: 'SUPPRIMER' },
    });

    expect(await depot.profils.parCouple(COUPLE_ID)).toEqual([]);
    expect(await depot.profils.photo(COUPLE_ID, GAELLE)).toBeUndefined();
  });
});

describe('export', () => {
  it('rend les profils et son propre portrait, scellés', async () => {
    const { app } = await monterServeur();
    await poser(app, ROCHAMBEAU);
    const exporte = async (qui: string) =>
      (
        await app.inject({
          method: 'GET',
          url: '/moi/export',
          headers: entete(qui),
        })
      ).json();

    expect((await exporte(ROCHAMBEAU)).portrait_scelle).toBe(PORTRAIT);
    expect((await exporte(GAELLE)).portrait_scelle).toBeUndefined();
    expect((await exporte(GAELLE)).profils).toHaveLength(1);
  });
});

describe('temps réel', () => {
  const aFermer: (() => unknown)[] = [];
  afterEach(async () => {
    for (const fermer of aFermer.splice(0)) await fermer();
  });

  it('prévient l’autre téléphone, sans notification poussée', async () => {
    const { app, transport } = await monterServeur();
    await app.listen({ port: 0, host: '127.0.0.1' });
    aFermer.push(() => app.close());
    const { port } = app.server.address() as { port: number };

    const socket = new WebSocket(
      `ws://127.0.0.1:${port}/appels/signal?jeton=${encodeURIComponent(jetonPour(GAELLE))}`,
    );
    aFermer.unshift(() => socket.close());
    const recus: { sorte?: string }[] = [];
    socket.on('message', (brut) => recus.push(JSON.parse(String(brut))));
    await new Promise((pret) => socket.once('open', pret));
    // Le serveur attache le socket après avoir vérifié le jeton.
    await new Promise((r) => setTimeout(r, 200));

    await poser(app, ROCHAMBEAU);
    await expect
      .poll(() => recus.filter((m) => m.sorte === 'profil'))
      .toEqual([{ sorte: 'profil', coupleId: COUPLE_ID }]);
    expect(transport.messages).toHaveLength(0);
  });
});

describe('photo du couple', () => {
  const adresse = `/couples/${COUPLE_ID}/couverture`;
  const demander = (
    app: App,
    method: 'GET' | 'PUT' | 'DELETE',
    qui: string,
    photoScellee?: unknown,
  ) =>
    app.inject({
      method,
      url: adresse,
      headers: entete(qui),
      ...(method === 'PUT' ? { payload: { photoScellee } } : {}),
    });

  it('est la même pour les deux, qui peuvent chacun la changer et la retirer', async () => {
    const { app } = await monterServeur();
    const { version } = (await demander(app, 'PUT', ROCHAMBEAU, PORTRAIT)).json();
    for (const qui of [ROCHAMBEAU, GAELLE]) {
      expect((await lire(app, qui)).json().couvertureVersion).toBe(version);
      expect((await demander(app, 'GET', qui)).json()).toEqual({
        version,
        photoScellee: PORTRAIT,
      });
    }

    await demander(app, 'PUT', GAELLE, 'm1.b.autre');
    expect((await demander(app, 'GET', ROCHAMBEAU)).json().photoScellee).toBe(
      'm1.b.autre',
    );
    expect((await demander(app, 'DELETE', ROCHAMBEAU)).statusCode).toBe(204);
    expect((await demander(app, 'GET', GAELLE)).statusCode).toBe(404);
    expect((await lire(app, GAELLE)).json().couvertureVersion).toBeUndefined();
  });

  it('refuse un intrus, le clair et l’excès de poids', async () => {
    const { app } = await monterServeur();
    await demander(app, 'PUT', ROCHAMBEAU, PORTRAIT);
    expect((await demander(app, 'GET', INTRUS)).statusCode).toBe(403);
    expect((await demander(app, 'PUT', INTRUS, PORTRAIT)).statusCode).toBe(403);
    expect((await demander(app, 'DELETE', INTRUS)).statusCode).toBe(403);
    expect((await demander(app, 'PUT', GAELLE, 'image')).statusCode).toBe(400);
    expect((await demander(app, 'PUT', GAELLE, 4)).statusCode).toBe(400);
    expect(
      (await demander(app, 'PUT', GAELLE, `m1.${'a'.repeat(POIDS_MAX_PORTRAIT)}`))
        .statusCode,
    ).toBe(413);
  });

  it('disparaît à la dissociation', async () => {
    const { app, depot } = await monterServeur();
    await demander(app, 'PUT', GAELLE, PORTRAIT);
    await dissocier(app, ROCHAMBEAU);
    expect(await depot.profils.couverture(COUPLE_ID)).toBeUndefined();
    expect((await demander(app, 'GET', GAELLE)).statusCode).toBe(410);
  });
});
