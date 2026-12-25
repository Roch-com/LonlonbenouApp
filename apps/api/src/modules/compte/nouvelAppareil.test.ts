/**
 * L'alerte de nouvel appareil.
 *
 * Le point à ne jamais perdre : elle ne va qu'au titulaire du compte. Son
 * partenaire n'apprend ni qu'il s'est connecté, ni depuis quoi.
 */
import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { creerPartage } from '@lonlonbenu/shared';
import { creerServeur } from '../../serveur.ts';
import { MODULES_SENSIBLES } from '../../domaine/depot.ts';
import { defiDepuisVerificateur } from '../../securite/oauth/serveurAutorisation.ts';
import { creerCourrierFactice, type Courrier } from '../courrier/courrier.ts';
import { creerTransportFactice } from '../notifications/transport.ts';
import {
  creerDepotDeTest,
  creerDepotOAuthDeTest,
} from '../../tests/depotDeTest.ts';
import { CONFIG_OAUTH } from '../../tests/aide.ts';
import { CLIENT_MOBILE } from '../../tests/clesDeTest.ts';

const MOI = 'moi@exemple.test';
const AUTRE = 'autre@exemple.test';
const MDP = 'un-mot-de-passe-solide';
const TEL = 'telephone-de-toujours';
const TABLETTE = 'tablette-toute-neuve';

interface Jetons {
  access_token: string;
  refresh_token: string;
}

async function monter(courrier: Courrier = creerCourrierFactice()) {
  const depot = await creerDepotDeTest();
  const depotOAuth = await creerDepotOAuthDeTest();
  const transport = creerTransportFactice();
  const { app } = await creerServeur({
    depot,
    depotOAuth,
    courrier,
    transport,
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

  /** Se connecte, et inscrit le téléphone aux notifications. */
  const connecter = async (
    courriel: string,
    id?: string,
    nom = id,
  ): Promise<Jetons> => {
    const verificateur = randomBytes(32).toString('base64url');
    const { code } = (
      await appeler('POST', '/oauth/authorize', undefined, {
        courriel,
        motDePasse: MDP,
        client_id: CLIENT_MOBILE,
        code_challenge: defiDepuisVerificateur(verificateur),
      })
    ).json();
    const reponse = await appeler('POST', '/oauth/token', undefined, {
      grant_type: 'authorization_code',
      code,
      code_verifier: verificateur,
      client_id: CLIENT_MOBILE,
      ...(id ? { appareil_id: id } : {}),
      ...(nom ? { appareil: nom } : {}),
    });
    expect(reponse.statusCode).toBe(200);
    const jetons = reponse.json() as Jetons;
    await appeler('POST', '/appareils', jetons, {
      jetonPush: `push-${courriel}-${id ?? 'sans'}`,
      plateforme: 'android',
    });
    return jetons;
  };

  const rafraichir = async (jetons: Jetons, id: string): Promise<Jetons> =>
    (
      await appeler('POST', '/oauth/token', undefined, {
        grant_type: 'refresh_token',
        refresh_token: jetons.refresh_token,
        client_id: CLIENT_MOBILE,
        appareil_id: id,
      })
    ).json();

  const moi = async (jetons: Jetons) =>
    (await appeler('GET', '/moi', jetons)).json().partenaireId as string;

  const courriels = () =>
    'messages' in courrier
      ? (courrier as ReturnType<typeof creerCourrierFactice>).messages
      : [];
  /** L'alerte part sans être attendue : on laisse le temps à une de trop. */
  const calme = () => new Promise((r) => setTimeout(r, 60));

  for (const courriel of [MOI, AUTRE]) {
    await appeler('POST', '/comptes', undefined, { courriel, motDePasse: MDP });
  }
  return {
    depot,
    depotOAuth,
    transport,
    appeler,
    connecter,
    rafraichir,
    moi,
    courriels,
    calme,
  };
}

describe('nouvel appareil', () => {
  it('ne dit rien du premier téléphone, ni d’un retour sur le même', async () => {
    const m = await monter();
    const jetons = await m.connecter(MOI, TEL);
    await m.appeler('POST', '/oauth/revoke', jetons, {
      refresh_token: jetons.refresh_token,
    });
    await m.connecter(MOI, TEL);
    await m.calme();
    expect(m.courriels()).toEqual([]);
    expect(m.transport.messages).toEqual([]);
  });

  it('prévient le titulaire : ses autres téléphones et son courriel', async () => {
    const m = await monter();
    await m.connecter(MOI, TEL);
    await m.connecter(MOI, TABLETTE, 'Galaxy Tab');
    await vi.waitFor(() => expect(m.courriels()).toHaveLength(1));
    await m.calme();

    expect(m.courriels()[0]!.destinataire).toBe(MOI);
    expect(m.courriels()[0]!.corps).toContain('Appareil : Galaxy Tab');
    expect(m.transport.messages).toHaveLength(1);
    expect(m.transport.messages[0]).toMatchObject({
      categorie: 'connexion',
      corps: 'Nouvelle connexion à votre compte.',
      appareil: { jetonPush: `push-${MOI}-${TEL}` },
    });
  });

  it('ne dit rien au partenaire, ni sur le moment ni dans son journal', async () => {
    const m = await monter();
    const lui = await m.connecter(AUTRE, 'le-telephone-de-l-autre');
    const elle = await m.connecter(MOI, TEL);
    const [idElle, idLui] = [await m.moi(elle), await m.moi(lui)];
    await m.depot.couples.enregistrer({
      id: 'c1',
      couple: {
        id: 'c1',
        depuis: '2019-11-23',
        partenaires: [
          { id: idElle, prenom: 'A', initiales: 'A' },
          { id: idLui, prenom: 'B', initiales: 'B' },
        ],
      },
      partages: Object.fromEntries(
        MODULES_SENSIBLES.map((x) => [x, creerPartage(x, idElle, idLui, true)]),
      ),
    });
    await m.connecter(MOI, TABLETTE);
    await vi.waitFor(() => expect(m.courriels()).toHaveLength(1));
    await m.calme();

    expect(m.courriels().map((c) => c.destinataire)).toEqual([MOI]);
    expect(m.transport.messages.map((x) => x.appareil.partenaireId)).toEqual([
      idElle,
    ]);
    expect(await m.depot.notifications.journal(idLui)).toEqual([]);
  });

  it('passe le silence nocturne', async () => {
    const m = await monter();
    const id = await m.moi(await m.connecter(MOI, TEL));
    const preferences = await m.depot.notifications.preferences(id);
    await m.depot.notifications.definirPreferences(id, {
      ...preferences,
      silence: { actif: true, debut: '00:00', fin: '23:59' },
    });
    await m.connecter(MOI, TABLETTE);
    await vi.waitFor(() => expect(m.transport.messages).toHaveLength(1));
  });

  it('prévient aussi quand l’appareil ne dit pas qui il est', async () => {
    const m = await monter();
    await m.connecter(MOI, TEL);
    await m.connecter(MOI);
    await vi.waitFor(() => expect(m.courriels()).toHaveLength(1));
    expect(m.courriels()[0]!.corps).toContain('Appareil : sans nom');
  });

  it('retient sans bruit un téléphone d’avant la mise à jour', async () => {
    const m = await monter();
    const ancien = await m.connecter(MOI);
    const neuf = await m.rafraichir(ancien, TEL);
    await m.appeler('POST', '/oauth/revoke', neuf, {
      refresh_token: neuf.refresh_token,
    });
    await m.connecter(MOI, TEL);
    await m.calme();
    expect(m.courriels()).toEqual([]);
  });

  it('annonce de nouveau un appareil qu’on avait déconnecté soi-même', async () => {
    const m = await monter();
    const ici = await m.connecter(MOI, TEL);
    await m.connecter(MOI, TABLETTE);
    await vi.waitFor(() => expect(m.courriels()).toHaveLength(1));
    await m.appeler('DELETE', '/moi/sessions', ici);
    await m.connecter(MOI, TABLETTE);
    await vi.waitFor(() => expect(m.courriels()).toHaveLength(2));

    const { sessions } = (await m.appeler('GET', '/moi/sessions', ici)).json();
    const autre = sessions.find((s: { courante: boolean }) => !s.courante);
    await m.appeler('DELETE', `/moi/sessions/${autre.id}`, ici);
    await m.connecter(MOI, TABLETTE);
    await vi.waitFor(() => expect(m.courriels()).toHaveLength(3));
    // Celui qui a fait le ménage, lui, reste connu.
    await m.connecter(MOI, TEL);
    await m.calme();
    expect(m.courriels()).toHaveLength(3);
  });

  it('laisse entrer même si le courriel ne part pas', async () => {
    const m = await monter({
      envoyer: async () => {
        throw new Error('fournisseur en panne');
      },
    });
    await m.connecter(MOI, TEL);
    await m.connecter(MOI, TABLETTE);
    await vi.waitFor(() => expect(m.transport.messages).toHaveLength(1));
  });

  it('s’efface avec le compte', async () => {
    const m = await monter();
    const jetons = await m.connecter(MOI, TEL);
    const id = await m.moi(jetons);
    const { appareilsConnus, rafraichissements } = m.depotOAuth;
    await appareilsConnus.retenir(id, 'empreinte', 's1');
    expect(await rafraichissements.dejaServi(id, '')).toBe(true);

    const reponse = await m.appeler('DELETE', '/moi', jetons, {
      confirmation: 'SUPPRIMER',
    });
    expect(reponse.statusCode).toBe(204);
    expect(await rafraichissements.dejaServi(id, '')).toBe(false);
    expect(await appareilsConnus.connait(id, 'empreinte')).toBe(false);
  });
});
