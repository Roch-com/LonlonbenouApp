/** Pôle ① — lire la conversation par pages, et reprendre un envoi sans doubler. */
import { describe, expect, it } from 'vitest';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';

type Serveur = Awaited<ReturnType<typeof monterServeur>>;

const URL = `/couples/${COUPLE_ID}/chat`;
const le = (minute: number) =>
  new Date(Date.UTC(2026, 0, 5, 10, minute)).toISOString();

const lire = async (s: Serveur, requete: string, qui = ROCHAMBEAU) =>
  (
    await s.app.inject({
      method: 'GET',
      url: `${URL}${requete}`,
      headers: entete(qui),
    })
  ).json();

const envoyer = (s: Serveur, corps: Record<string, unknown>, qui = GAELLE) =>
  s.app.inject({ method: 'POST', url: URL, headers: entete(qui), payload: corps });

/** Des messages `m00`, `m01`… un par minute, sauf mention contraire. */
async function remplir(
  s: Serveur,
  nombre: number,
  minute: (i: number) => number = (i) => i,
) {
  for (let i = 0; i < nombre; i++) {
    const id = `m${String(i).padStart(2, '0')}`;
    await s.depot.chat.ajouter(COUPLE_ID, {
      id,
      auteurId: i % 2 ? ROCHAMBEAU : GAELLE,
      enveloppe: `m1.n.${id}`,
      envoyeLe: le(minute(i)),
    });
  }
}

const ids = (messages: { id: string }[]) => messages.map((m) => m.id);

describe('compatibilité', () => {
  it('sans paramètre, rend tout l’historique, audio compris, et rien d’autre', async () => {
    const s = await monterServeur();
    await remplir(s, 60);
    await envoyer(s, {
      enveloppe: 'm1.n.voix',
      vocal: { audioScelle: 'm1.n.audio', dureeS: 4 },
    });

    const reponse = await lire(s, '');
    expect(Object.keys(reponse)).toEqual(['messages']);
    expect(reponse.messages).toHaveLength(61);
    const dernier = reponse.messages.at(-1);
    expect(dernier.vocal).toEqual({ audioScelle: 'm1.n.audio', dureeS: 4 });
    expect(Object.keys(dernier).sort()).toEqual(
      ['auteurId', 'enveloppe', 'envoyeLe', 'id', 'vocal']
        .concat('reactions' in dernier ? ['reactions'] : [])
        .sort(),
    );
  });
});

describe('pages', () => {
  it('remonte tout le fil sans trou ni doublon, même à dates égales', async () => {
    const s = await monterServeur();
    // Cinq messages par minute : les coupures tombent au milieu d'une égalité.
    await remplir(s, 23, (i) => Math.floor(i / 5));

    let page = await lire(s, '?limite=4');
    let vus = ids(page.messages);
    while (page.suite) {
      page = await lire(s, `?limite=4&avant=${encodeURIComponent(page.suite)}`);
      expect(page.messages.length).toBeGreaterThan(0);
      vus = [...ids(page.messages), ...vus];
    }
    expect(vus).toEqual(
      Array.from({ length: 23 }, (_, i) => `m${String(i).padStart(2, '0')}`),
    );
  });

  it('n’annonce pas de suite quand la page tombe juste', async () => {
    const s = await monterServeur();
    await remplir(s, 4);
    expect((await lire(s, '?limite=4')).suite).toBeUndefined();
  });

  it('compte tous les non-lus et joint l’épingle et les messages cités', async () => {
    const s = await monterServeur();
    await remplir(s, 20);
    await s.app.inject({
      method: 'PUT',
      url: `${URL}/epingle`,
      headers: entete(GAELLE),
      payload: { messageId: 'm01' },
    });

    const page = await lire(s, '?limite=4&avec=m03,m19,absent');
    expect(page.nonLus).toBe(10);
    expect(page.epingle.messageId).toBe('m01');
    // m19 est déjà dans la page.
    expect(ids(page.annexes).sort()).toEqual(['m01', 'm03']);

    const cites = await lire(s, '/messages?ids=m05,absent');
    expect(ids(cites.messages)).toEqual(['m05']);
  });

  it('signale ce qui a changé plus haut que la page', async () => {
    const s = await monterServeur();
    await remplir(s, 20);
    const depuis = encodeURIComponent(new Date(Date.now() - 60_000).toISOString());
    expect((await lire(s, `?limite=4&depuis=${depuis}`)).modifies).toEqual([]);

    await s.app.inject({
      method: 'DELETE',
      url: `${URL}/messages/m02`,
      headers: entete(GAELLE),
    });
    const reaction = (corps: object) =>
      s.app.inject({
        method: 'PUT',
        url: `${URL}/messages/m03/reaction`,
        headers: entete(GAELLE),
        payload: corps,
      });
    await reaction({ emojiScelle: 'm1.n.coeur' });
    // Une réaction retirée ne laisse aucune ligne : elle doit se voir aussi.
    await reaction({});

    const { modifies, modifiesTronques } = await lire(
      s,
      `?limite=4&depuis=${depuis}`,
    );
    expect(ids(modifies).sort()).toEqual(['m02', 'm03']);
    expect(
      modifies.find((m: { id: string }) => m.id === 'm02').retireLe,
    ).toBeTruthy();
    expect(modifiesTronques).toBe(false);
  });

  it('signale aussi les messages lus', async () => {
    const s = await monterServeur();
    await remplir(s, 6);
    await s.app.inject({
      method: 'PUT',
      url: `${URL}/lecture`,
      headers: entete(ROCHAMBEAU),
    });
    const depuis = encodeURIComponent(new Date(Date.now() - 60_000).toISOString());
    const page = await lire(s, `?limite=1&depuis=${depuis}`, GAELLE);
    expect(ids(page.modifies).sort()).toEqual(['m00', 'm02', 'm04']);
    expect((await lire(s, '?limite=1')).nonLus).toBe(0);
  });

  it('refuse un curseur illisible et un inconnu', async () => {
    const s = await monterServeur();
    expect((await lire(s, '?limite=4&avant=nimporte')).motif).toBe(
      'curseur_invalide',
    );
    for (const chemin of ['?limite=4', '/messages?ids=a', '/messages/a/audio']) {
      const reponse = await s.app.inject({
        method: 'GET',
        url: `${URL}${chemin}`,
        headers: entete(INTRUS),
      });
      expect(reponse.statusCode).toBe(403);
    }
  });
});

describe('notes vocales', () => {
  it('ne descend que la durée, et l’audio à la demande', async () => {
    const s = await monterServeur();
    const { message } = (
      await envoyer(s, {
        enveloppe: 'm1.n.voix',
        vocal: { audioScelle: 'm1.n.audio', dureeS: 4 },
      })
    ).json();

    const page = await lire(s, '?limite=4');
    expect(page.messages[0].vocal).toEqual({ dureeS: 4 });
    expect(JSON.stringify(page)).not.toContain('m1.n.audio');
    expect((await lire(s, `/messages/${message.id}/audio`)).audioScelle).toBe(
      'm1.n.audio',
    );
  });
});

describe('messages programmés', () => {
  it('restent invisibles avant l’heure, puis arrivent au bas du fil', async () => {
    const s = await monterServeur();
    await remplir(s, 6);
    const programme = (id: string, remettreLe: string) =>
      s.depot.chat.ajouter(COUPLE_ID, {
        id,
        auteurId: GAELLE,
        enveloppe: `m1.n.${id}`,
        envoyeLe: le(0),
        remettreLe,
        vocal: { audioScelle: 'm1.n.surprise', dureeS: 3 },
      });
    await programme('futur', new Date(Date.now() + 3_600_000).toISOString());
    await programme('remis', le(30));

    const page = await lire(s, '?limite=3&avec=futur');
    expect(ids(page.messages)).toEqual(['m04', 'm05', 'remis']);
    expect(page.messages[2].envoyeLe).toBe(le(30));
    expect(page.annexes).toEqual([]);
    // Trois de Gaëlle, plus celui qui vient d'être remis.
    expect(page.nonLus).toBe(4);
    expect((await lire(s, '/messages/futur/audio')).motif).toBe('introuvable');
  });
});

describe('envoi repris', () => {
  it('ne crée qu’un message, même repris en même temps', async () => {
    const s = await monterServeur();
    const corps = {
      enveloppe: 'm1.n.bonjour',
      idClient: 'local-0123456789',
      vocal: { audioScelle: 'm1.n.audio', dureeS: 4 },
    };
    const reponses = await Promise.all([envoyer(s, corps), envoyer(s, corps)]);
    reponses.push(await envoyer(s, corps));

    for (const r of reponses) expect(r.statusCode).toBe(201);
    expect(new Set(reponses.map((r) => r.json().message.id)).size).toBe(1);
    const { messages } = await lire(s, '');
    expect(messages).toHaveLength(1);
    expect(messages[0].vocal.audioScelle).toBe('m1.n.audio');
  });

  it('sépare les personnes, et laisse les anciens téléphones envoyer deux fois', async () => {
    const s = await monterServeur();
    const corps = { enveloppe: 'm1.n.bonjour', idClient: 'local-0123456789' };
    await envoyer(s, corps, GAELLE);
    await envoyer(s, corps, ROCHAMBEAU);
    await envoyer(s, { enveloppe: 'm1.n.x' });
    await envoyer(s, { enveloppe: 'm1.n.x' });
    expect((await lire(s, '')).messages).toHaveLength(4);
  });

  it('refuse un identifiant démesuré', async () => {
    const s = await monterServeur();
    const r = await envoyer(s, { enveloppe: 'm1.n.x', idClient: 'a'.repeat(500) });
    expect(r.statusCode).toBe(400);
  });
});
