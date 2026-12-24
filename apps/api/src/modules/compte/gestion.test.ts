/**
 * Gérer son compte soi-même : mot de passe, adresse, appareils connectés.
 *
 * Le point à ne jamais perdre : rien ici ne parle du partenaire. Ni ses
 * appareils, ni ses connexions.
 */
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { creerServeur } from '../../serveur.ts';
import { defiDepuisVerificateur } from '../../securite/oauth/serveurAutorisation.ts';
import { creerTransportFactice } from '../notifications/transport.ts';
import { creerCourrierFactice, type Courrier } from '../courrier/courrier.ts';
import {
  creerDepotDeTest,
  creerDepotOAuthDeTest,
} from '../../tests/depotDeTest.ts';
import { CONFIG_OAUTH } from '../../tests/aide.ts';
import { CLIENT_MOBILE, jetonDeTest } from '../../tests/clesDeTest.ts';
import { creerFreinEssais } from './essais.ts';
import { nettoyerNomAppareil } from './sessions.service.ts';

const MOI = 'moi@exemple.test';
const AUTRE = 'autre@exemple.test';
const NOUVELLE = 'nouvelle@exemple.test';
const MDP = 'un-mot-de-passe-solide';
const MDP2 = 'un-autre-mot-de-passe';

interface Jetons {
  access_token: string;
  refresh_token: string;
}

async function monter(courrier: Courrier = creerCourrierFactice()) {
  const depot = await creerDepotDeTest();
  const depotOAuth = await creerDepotOAuthDeTest();
  const { app } = await creerServeur({
    depot,
    depotOAuth,
    courrier,
    transport: creerTransportFactice(),
    oauth: CONFIG_OAUTH,
  });

  const appeler = (
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    jetons?: Jetons,
    payload?: object,
  ) =>
    app.inject({
      method,
      url,
      ...(jetons
        ? { headers: { authorization: `Bearer ${jetons.access_token}` } }
        : {}),
      ...(payload ? { payload } : {}),
    });

  const autoriser = (courriel: string, motDePasse: string, defi = 'x'.repeat(43)) =>
    appeler('POST', '/oauth/authorize', undefined, {
      courriel,
      motDePasse,
      client_id: CLIENT_MOBILE,
      code_challenge: defi,
    });

  const connecter = async (
    courriel: string,
    appareil?: string,
    motDePasse = MDP,
  ): Promise<Jetons> => {
    const verificateur = randomBytes(32).toString('base64url');
    const { code } = (
      await autoriser(courriel, motDePasse, defiDepuisVerificateur(verificateur))
    ).json();
    const reponse = await appeler('POST', '/oauth/token', undefined, {
      grant_type: 'authorization_code',
      code,
      code_verifier: verificateur,
      client_id: CLIENT_MOBILE,
      ...(appareil ? { appareil } : {}),
    });
    return reponse.json();
  };

  const rafraichir = (jetons: Jetons, appareil?: string) =>
    appeler('POST', '/oauth/token', undefined, {
      grant_type: 'refresh_token',
      refresh_token: jetons.refresh_token,
      client_id: CLIENT_MOBILE,
      ...(appareil ? { appareil } : {}),
    });

  const lister = async (jetons: Jetons) =>
    (await appeler('GET', '/moi/sessions', jetons)).json().sessions as {
      id: string;
      appareil?: string;
      ouverteLe: string;
      activeLe: string;
      courante: boolean;
    }[];

  for (const courriel of [MOI, AUTRE]) {
    await appeler('POST', '/comptes', undefined, { courriel, motDePasse: MDP });
  }
  return { depot, appeler, autoriser, connecter, rafraichir, lister };
}

const codeDe = (corps?: string) => corps?.match(/Votre code : (\S+)/)?.[1];

describe('appareils connectés', () => {
  it('liste les siens, nomme celui-ci, et ne dit rien de ceux de l’autre', async () => {
    const m = await monter();
    const telephone = await m.connecter(MOI, 'Pixel 8');
    await m.connecter(MOI, 'Galaxy A54');
    const autre = await m.connecter(AUTRE, 'iPhone');

    const miennes = await m.lister(telephone);
    expect(miennes.map((s) => s.appareil).sort()).toEqual([
      'Galaxy A54',
      'Pixel 8',
    ]);
    expect(miennes.filter((s) => s.courante).map((s) => s.appareil)).toEqual([
      'Pixel 8',
    ]);
    expect((await m.lister(autre)).map((s) => s.appareil)).toEqual(['iPhone']);
  });

  it('reste une seule ligne après rotation, et garde son nom', async () => {
    const m = await monter();
    const avant = await m.connecter(MOI, 'Pixel 8');
    const [session] = await m.lister(avant);
    const apres = (await m.rafraichir(avant)).json() as Jetons;

    const suite = await m.lister(apres);
    expect(suite).toHaveLength(1);
    expect(suite[0]).toMatchObject({
      id: session!.id,
      appareil: 'Pixel 8',
      ouverteLe: session!.ouverteLe,
      courante: true,
    });
  });

  it('nomme à la rotation une session ouverte avant cette version', async () => {
    const m = await monter();
    const ancienne = await m.connecter(MOI);
    expect((await m.lister(ancienne))[0]!.appareil).toBeUndefined();

    const jetons = (await m.rafraichir(ancienne, 'Pixel 8')).json() as Jetons;
    expect((await m.lister(jetons))[0]!.appareil).toBe('Pixel 8');
  });

  it('déconnecte un appareil sur-le-champ, notifications comprises', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI, 'Pixel 8');
    const perdu = await m.connecter(MOI, 'Galaxy A54');
    for (const [jetons, jetonPush] of [
      [ici, 'push-ici'],
      [perdu, 'push-perdu'],
    ] as const) {
      await m.appeler('POST', '/appareils', jetons, {
        jetonPush,
        plateforme: 'android',
      });
    }

    const cible = (await m.lister(ici)).find((s) => !s.courante)!;
    const reponse = await m.appeler('DELETE', `/moi/sessions/${cible.id}`, ici);
    expect(reponse.statusCode).toBe(204);

    // Le jeton d'accès encore valable ne sert plus : pas dix minutes de sursis.
    expect((await m.appeler('GET', '/moi', perdu)).statusCode).toBe(401);
    expect((await m.rafraichir(perdu)).statusCode).toBe(400);
    expect((await m.appeler('GET', '/moi', ici)).statusCode).toBe(200);

    const { partenaireId } = (await m.appeler('GET', '/moi', ici)).json();
    const appareils = await m.depot.appareils.parPartenaire(partenaireId);
    expect(appareils.map((a) => a.jetonPush)).toEqual(['push-ici']);
  });

  it('ne ferme jamais la session d’une autre personne', async () => {
    const m = await monter();
    const moi = await m.connecter(MOI);
    const autre = await m.connecter(AUTRE);
    const [sienne] = await m.lister(autre);

    const reponse = await m.appeler('DELETE', `/moi/sessions/${sienne!.id}`, moi);
    const inventee = await m.appeler('DELETE', '/moi/sessions/inventee', moi);
    expect(reponse.statusCode).toBe(404);
    expect(reponse.body).toBe(inventee.body);
    expect((await m.appeler('GET', '/moi', autre)).statusCode).toBe(200);
  });

  it('déconnecte tous les autres, et eux seulement', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI);
    const b = await m.connecter(MOI);
    const c = await m.connecter(MOI);
    const autre = await m.connecter(AUTRE);

    const reponse = await m.appeler('DELETE', '/moi/sessions', ici);
    expect(reponse.json()).toEqual({ fermees: 2 });
    for (const jetons of [b, c]) {
      expect((await m.appeler('GET', '/moi', jetons)).statusCode).toBe(401);
    }
    expect((await m.appeler('GET', '/moi', autre)).statusCode).toBe(200);
    expect(await m.lister(ici)).toHaveLength(1);
  });

  it('demande un jeton neuf quand celui-ci ne dit pas sa session', async () => {
    const m = await monter();
    const ancien = {
      access_token: await jetonDeTest('quelqu-un'),
      refresh_token: '',
    };
    expect((await m.appeler('DELETE', '/moi/sessions', ancien)).statusCode).toBe(
      401,
    );
  });

  it('ne notifie plus un téléphone qui s’est déconnecté', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI);
    const { partenaireId } = (await m.appeler('GET', '/moi', ici)).json();
    await m.appeler('POST', '/appareils', ici, {
      jetonPush: 'push-ici',
      plateforme: 'android',
    });

    await m.appeler('POST', '/oauth/revoke', ici, {
      refresh_token: ici.refresh_token,
    });
    expect(await m.depot.appareils.parPartenaire(partenaireId)).toEqual([]);
  });

  it('borne le nom annoncé', () => {
    expect(nettoyerNomAppareil('  Pixel\n\u202e 8  ')).toBe('Pixel 8');
    expect(nettoyerNomAppareil('x'.repeat(200))).toHaveLength(60);
    expect(nettoyerNomAppareil(' ')).toBeUndefined();
    expect(nettoyerNomAppareil({ a: 1 })).toBeUndefined();
  });
});

describe('changer son mot de passe', () => {
  it('garde cet appareil et déconnecte les autres', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI);
    const ailleurs = await m.connecter(MOI);

    const reponse = await m.appeler('POST', '/moi/mot-de-passe', ici, {
      actuel: MDP,
      nouveau: MDP2,
    });
    expect(reponse.json()).toEqual({ fermees: 1 });

    expect((await m.appeler('GET', '/moi', ailleurs)).statusCode).toBe(401);
    expect((await m.rafraichir(ici)).statusCode).toBe(200);
    expect((await m.autoriser(MOI, MDP)).statusCode).toBe(401);
    expect((await m.autoriser(MOI, MDP2)).statusCode).toBe(201);
  });

  it('exige l’ancien, sans répondre 401', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI);
    const reponse = await m.appeler('POST', '/moi/mot-de-passe', ici, {
      actuel: 'pas-le-bon-du-tout',
      nouveau: MDP2,
    });
    expect(reponse.statusCode).toBe(403);
    expect(reponse.json().motif).toBe('mot_de_passe_incorrect');
    expect((await m.autoriser(MOI, MDP)).statusCode).toBe(201);
  });

  it('refuse un mot de passe trop court', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI);
    const reponse = await m.appeler('POST', '/moi/mot-de-passe', ici, {
      actuel: MDP,
      nouveau: 'court',
    });
    expect(reponse.json().motif).toBe('mot_de_passe_trop_court');
  });

  it('bloque après cinq essais, même avec le bon mot de passe', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI);
    const essayer = (actuel: string) =>
      m.appeler('POST', '/moi/mot-de-passe', ici, { actuel, nouveau: MDP2 });
    for (let i = 0; i < 5; i++) {
      expect((await essayer('pas-le-bon')).statusCode).toBe(403);
    }
    expect((await essayer(MDP)).statusCode).toBe(429);
  });

  it('rouvre après un quart d’heure', () => {
    let heure = 0;
    const frein = creerFreinEssais(() => heure);
    for (let i = 0; i < 5; i++) frein.noterUnEchec('a');
    expect(frein.bloque('a')).toBe(true);
    expect(frein.bloque('b')).toBe(false);
    heure = 15 * 60_000;
    expect(frein.bloque('a')).toBe(false);
  });

  it('annule un code de réinitialisation encore en circulation', async () => {
    const courrier = creerCourrierFactice();
    const m = await monter(courrier);
    const ici = await m.connecter(MOI);
    await m.appeler('POST', '/mot-de-passe/demandes', undefined, { courriel: MOI });
    await m.appeler('POST', '/moi/mot-de-passe', ici, {
      actuel: MDP,
      nouveau: MDP2,
    });

    const reponse = await m.appeler(
      'POST',
      '/mot-de-passe/reinitialisations',
      undefined,
      { code: codeDe(courrier.messages[0]!.corps), motDePasse: MDP },
    );
    expect(reponse.statusCode).toBe(400);
  });

  it('une réinitialisation par code ferme toutes les sessions', async () => {
    const courrier = creerCourrierFactice();
    const m = await monter(courrier);
    const intrus = await m.connecter(MOI);
    await m.appeler('POST', '/mot-de-passe/demandes', undefined, { courriel: MOI });
    await m.appeler('POST', '/mot-de-passe/reinitialisations', undefined, {
      code: codeDe(courrier.messages[0]!.corps),
      motDePasse: MDP2,
    });
    expect((await m.appeler('GET', '/moi', intrus)).statusCode).toBe(401);
    expect((await m.rafraichir(intrus)).statusCode).toBe(400);
  });
});

describe('changer son adresse', () => {
  async function demander(courriel = NOUVELLE, motDePasse = MDP) {
    const courrier = creerCourrierFactice();
    const m = await monter(courrier);
    const ici = await m.connecter(MOI);
    const reponse = await m.appeler('POST', '/moi/courriel/demandes', ici, {
      courriel,
      motDePasse,
    });
    return { ...m, courrier, ici, reponse };
  }

  it('envoie le code à la nouvelle adresse, l’avis à l’ancienne', async () => {
    const m = await demander(' Nouvelle@Exemple.test ');
    expect(m.reponse.statusCode).toBe(202);
    expect(m.courrier.messages.map((x) => x.destinataire)).toEqual([NOUVELLE]);
    // Rien n'a bougé tant que le code n'est pas revenu.
    expect((await m.appeler('GET', '/moi/compte', m.ici)).json()).toEqual({
      courriel: MOI,
    });

    const code = codeDe(m.courrier.messages[0]!.corps);
    const confirme = await m.appeler('POST', '/moi/courriel', m.ici, { code });
    expect(confirme.json()).toEqual({ courriel: NOUVELLE });

    expect(m.courrier.messages[1]!.destinataire).toBe(MOI);
    // L'ancienne boîte n'a pas à apprendre la nouvelle adresse.
    expect(m.courrier.messages[1]!.corps).not.toContain(NOUVELLE);
    expect((await m.autoriser(NOUVELLE, MDP)).statusCode).toBe(201);
    expect((await m.autoriser(MOI, MDP)).statusCode).toBe(401);
    expect(
      (await m.appeler('POST', '/moi/courriel', m.ici, { code })).statusCode,
    ).toBe(400);
  });

  it('exige le mot de passe', async () => {
    const m = await demander(NOUVELLE, 'pas-le-bon');
    expect(m.reponse.statusCode).toBe(403);
    expect(m.courrier.messages).toEqual([]);
  });

  it('refuse une adresse incomplète ou inchangée', async () => {
    expect((await demander('gaelle')).reponse.json().motif).toBe(
      'courriel_invalide',
    );
    expect((await demander(MOI)).reponse.json().motif).toBe('meme_courriel');
  });

  it('ne révèle pas qu’une adresse sert déjà', async () => {
    const libre = await demander(NOUVELLE);
    const prise = await demander(AUTRE);
    expect(prise.reponse.statusCode).toBe(libre.reponse.statusCode);
    expect(Object.keys(prise.reponse.json())).toEqual(
      Object.keys(libre.reponse.json()),
    );
    // Seule la personne qui lit cette boîte l'apprend, et sans code.
    expect(prise.courrier.messages[0]!.destinataire).toBe(AUTRE);
    expect(codeDe(prise.courrier.messages[0]!.corps)).toBeUndefined();
  });

  it('brûle le code après cinq essais', async () => {
    const m = await demander();
    for (let i = 0; i < 5; i++) {
      await m.appeler('POST', '/moi/courriel', m.ici, { code: 'AAAA-AAAA' });
    }
    const reponse = await m.appeler('POST', '/moi/courriel', m.ici, {
      code: codeDe(m.courrier.messages[0]!.corps),
    });
    expect(reponse.json().motif).toBe('trop_d_essais');
  });

  it('ce code ne change pas un mot de passe, ni l’adresse d’un autre', async () => {
    const m = await demander();
    const code = codeDe(m.courrier.messages[0]!.corps);
    const reinitialisation = await m.appeler(
      'POST',
      '/mot-de-passe/reinitialisations',
      undefined,
      { code, motDePasse: MDP2 },
    );
    expect(reinitialisation.statusCode).toBe(400);

    const autre = await m.connecter(AUTRE);
    expect(
      (await m.appeler('POST', '/moi/courriel', autre, { code })).statusCode,
    ).toBe(400);
  });

  it('dit que le code n’est pas parti', async () => {
    const m = await monter({
      envoyer: async () => {
        throw new Error('fournisseur en panne');
      },
    });
    const ici = await m.connecter(MOI);
    const reponse = await m.appeler('POST', '/moi/courriel/demandes', ici, {
      courriel: NOUVELLE,
      motDePasse: MDP,
    });
    expect(reponse.statusCode).toBe(502);
  });
});

describe('effacer son compte', () => {
  it('ne laisse ni session ni nom de téléphone', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI, 'Pixel 8');
    await m.appeler('DELETE', '/moi', ici, { confirmation: 'SUPPRIMER' });
    expect(await m.lister(ici)).toEqual([]);
    expect((await m.rafraichir(ici)).statusCode).toBe(400);
  });
});
