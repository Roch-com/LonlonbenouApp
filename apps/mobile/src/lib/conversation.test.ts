import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ajouterAnciens,
  ajouterRecu,
  cleDeLigne,
  confirmerEnvoi,
  construireCitations,
  construireLignes,
  creerOuvreur,
  fusionnerPage,
  oublierLesClesDeLigne,
} from './conversation';

const MAINTENANT = new Date(2026, 5, 12, 18, 0);
const le = (jour: number, h = 10) => new Date(2026, 5, jour, h).toISOString();

const message = (
  id: string,
  auteurId: string,
  envoyeLe: string,
  type = 'texte',
) => ({
  id,
  auteurId,
  envoyeLe,
  type,
});

const scelle = (
  id: string,
  plus: {
    luLe?: string;
    enveloppe?: string;
    retireLe?: string;
    envoyeLe?: string;
  } = {},
) => ({
  id,
  enveloppe: `m1.${id}`,
  // Les identifiants de test suivent l'ordre du temps.
  envoyeLe: id,
  ...plus,
});

beforeEach(oublierLesClesDeLigne);

describe('lignes de la liste inversée', () => {
  it('met le dernier message en tête et chaque jour au-dessus des siens', () => {
    const lignes = construireLignes(
      [
        message('a', 'x', le(11)),
        message('b', 'x', le(12)),
        message('c', 'y', le(12)),
      ],
      MAINTENANT,
    );
    expect(lignes.map((l) => (l.sorte === 'jour' ? l.libelle : l.cle))).toEqual([
      'c',
      'b',
      "Aujourd'hui",
      'a',
      'Hier',
    ]);
  });

  it('groupe selon l’ordre du temps, pas celui de la liste', () => {
    const lignes = construireLignes(
      [
        message('a', 'x', le(12, 9)),
        message('b', 'x', le(12, 10)),
        message('c', 'x', le(12, 11), 'note_douce'),
      ],
      MAINTENANT,
    );
    const parCle = new Map(lignes.map((l) => [l.cle, l]));
    expect(parCle.get('a')).toMatchObject({
      suiteDuPrecedent: false,
      dernierDuGroupe: false,
    });
    expect(parCle.get('b')).toMatchObject({
      suiteDuPrecedent: true,
      dernierDuGroupe: true,
    });
    expect(parCle.get('c')).toMatchObject({
      suiteDuPrecedent: false,
      dernierDuGroupe: true,
    });
  });

  it('ne rend jamais deux fois la même clé, même si les dates se croisent', () => {
    const cles = construireLignes(
      [
        message('a', 'x', le(12)),
        message('b', 'x', le(11)),
        message('c', 'x', le(12)),
      ],
      MAINTENANT,
    ).map((l) => l.cle);
    expect(new Set(cles).size).toBe(cles.length);
  });

  it('accepte un fil vide', () => {
    expect(construireLignes([])).toEqual([]);
  });
});

describe('citations', () => {
  it('retient le message cité, sauf s’il est introuvable ou illisible', () => {
    const m = (id: string, repondA?: string, illisible = false) => ({
      id,
      auteurId: 'moi',
      illisible,
      ...(repondA ? { repondA } : {}),
    });
    const table = construireCitations(
      [m('a'), m('i', undefined, true), m('b', 'a'), m('c', 'i'), m('d', 'absent')],
      'moi',
      (x) => `texte ${x.id}`,
    );
    expect([...table]).toEqual([
      ['b', { messageId: 'a', auteurEstMoi: true, texte: 'texte a' }],
    ]);
  });
});

describe('dernière page', () => {
  const noms = (messages: { id: string }[]) => messages.map((m) => m.id);
  const fil = (...ids: string[]) => ids.map((id) => scelle(id));
  const options = (connus: string[], changementsDemandes = true) => ({
    connusAvant: new Set(connus),
    changementsDemandes,
  });

  it('garde ce qui est plus ancien, et le même tableau si rien n’a bougé', () => {
    const messages = fil('a', 'b', 'c', 'd');
    const fusion = fusionnerPage(
      { messages: fil('c', 'd'), suite: 'vers-b' },
      { messages, curseur: 'vers-0' },
      options(['a', 'b', 'c', 'd']),
    );
    expect(fusion.messages).toBe(messages);
    expect(fusion.curseur).toBe('vers-0');
  });

  it('applique aux anciens ce qui a changé depuis', () => {
    const fusion = fusionnerPage(
      {
        messages: fil('c', 'd'),
        suite: 'x',
        modifies: [scelle('a', { retireLe: 'hier', enveloppe: 'm1.vide' })],
      },
      { messages: fil('a', 'b', 'c') },
      options(['a', 'b', 'c']),
    );
    expect(noms(fusion.messages)).toEqual(['a', 'b', 'c', 'd']);
    expect(fusion.messages[0]!.enveloppe).toBe('m1.vide');
  });

  it('oublie les anciens s’il y a un trou, ou si on ignore ce qui a changé', () => {
    const page = { messages: fil('c', 'd'), suite: 'vers-b' };
    const attendu = { messages: ['c', 'd'], curseur: 'vers-b' };
    const lire = (
      f: ReturnType<typeof fusionnerPage<ReturnType<typeof scelle>>>,
    ) => ({
      messages: noms(f.messages),
      curseur: f.curseur,
    });

    // Rien en commun : il manque peut-être des messages entre les deux.
    expect(
      lire(fusionnerPage(page, { messages: fil('a') }, options(['a']))),
    ).toEqual(attendu);
    const cache = { messages: fil('a', 'c') };
    expect(lire(fusionnerPage(page, cache, options(['a', 'c'], false)))).toEqual(
      attendu,
    );
    expect(
      lire(
        fusionnerPage(
          { ...page, modifiesTronques: true },
          cache,
          options(['a', 'c']),
        ),
      ),
    ).toEqual(attendu);
  });

  it('voit le trou qu’un message poussé avant la lecture cacherait', () => {
    const fusion = fusionnerPage(
      { messages: fil('c', 'd', 'e'), suite: 'vers-b' },
      { messages: fil('a', 'e') },
      options(['a', 'e']),
    );
    expect(noms(fusion.messages)).toEqual(['c', 'd', 'e']);
    expect(fusion.curseur).toBe('vers-b');
  });

  it('retire ce que le serveur ne connaît plus', () => {
    const fusion = fusionnerPage(
      { messages: fil('b') },
      { messages: fil('a', 'b', 'c') },
      options(['a', 'b', 'c']),
    );
    expect(noms(fusion.messages)).toEqual(['b']);
    expect(fusion.curseur).toBeUndefined();
  });

  it('garde ce qui est arrivé pendant la lecture et l’envoi en souffrance', () => {
    const fusion = fusionnerPage(
      { messages: fil('a') },
      { messages: fil('a', 'b', 'local-1') },
      options(['a', 'local-1']),
    );
    expect(noms(fusion.messages)).toEqual(['a', 'b', 'local-1']);
  });

  it('ne double pas un envoi que le serveur connaît déjà', () => {
    const fusion = fusionnerPage(
      { messages: [scelle('vrai', { enveloppe: 'm1.x' })] },
      { messages: [scelle('local-1', { enveloppe: 'm1.x' })] },
      options(['local-1']),
    ).messages;
    expect(noms(fusion)).toEqual(['vrai']);
    expect(cleDeLigne('vrai')).toBe('local-1');
    // La réponse à l'envoi arrive ensuite.
    expect(confirmerEnvoi(fusion, 'local-1', scelle('vrai'))).toHaveLength(1);
  });
});

describe('fil local', () => {
  const noms = (messages: { id: string }[]) => messages.map((m) => m.id);

  it('garde la clé de la bulle quand l’envoi est confirmé', () => {
    const suite = confirmerEnvoi([scelle('local-1')], 'local-1', scelle('vrai'));
    expect(noms(suite)).toEqual(['vrai']);
    expect(cleDeLigne('vrai')).toBe('local-1');
  });

  it('ne remet rien dans un fil vidé entre-temps', () => {
    expect(confirmerEnvoi([], 'local-1', scelle('vrai'))).toEqual([]);
  });

  it('laisse les envois en souffrance au bas du fil', () => {
    const avant = [scelle('a'), scelle('local-1')];
    expect(noms(ajouterRecu(avant, scelle('b')))).toEqual(['a', 'b', 'local-1']);
  });

  it('ajoute une page ancienne sans doublon', () => {
    expect(noms(ajouterAnciens([scelle('b')], [scelle('a'), scelle('b')]))).toEqual(
      ['a', 'b'],
    );
  });

  it('range un envoi d’hier sous le jour courant', () => {
    const lignes = construireLignes(
      [message('a', 'x', le(12)), message('local-1', 'x', le(11))],
      MAINTENANT,
    );
    expect(lignes.filter((l) => l.sorte === 'jour')).toHaveLength(1);
  });
});

describe('ouverture progressive', () => {
  const cent = Array.from({ length: 100 }, (_, i) => scelle(`m${i}`));

  it('commence par les plus récents, puis complète', () => {
    const ouvrir = vi.fn((s: { id: string }) => ({ id: s.id }));
    const ouvreur = creerOuvreur(ouvrir);

    const debut = ouvreur.lire(cent, 'cle', 10);
    expect(debut.complet).toBe(false);
    expect(debut.fil.map((l) => l.id)).toEqual(cent.slice(90).map((m) => m.id));

    expect(ouvreur.avancer(cent, 'cle', 10_000)).toBe(true);
    const fin = ouvreur.lire(cent, 'cle', 10);
    expect(fin.complet).toBe(true);
    expect(fin.fil).toHaveLength(100);
    expect(ouvrir).toHaveBeenCalledTimes(100);
  });

  it('rend le même fil sans rien rouvrir, et ne refait que ce qui change', () => {
    const ouvrir = vi.fn((s: { id: string }) => ({ id: s.id }));
    const ouvreur = creerOuvreur(ouvrir);
    const avant = ouvreur.lire(cent, 'cle', 200).fil;

    expect(
      ouvreur.lire(
        cent.map((m) => ({ ...m })),
        'cle',
        10,
      ).fil,
    ).toBe(avant);
    expect(ouvrir).toHaveBeenCalledTimes(100);

    const lu = cent.map((m, i) => (i === 3 ? { ...m, luLe: 'x' } : m));
    const apres = ouvreur.lire(lu, 'cle', 10).fil;
    expect(ouvrir).toHaveBeenCalledTimes(101);
    expect(apres[3]).not.toBe(avant[3]);
    expect(apres[4]).toBe(avant[4]);
  });

  it('oublie tout au changement de clé', () => {
    const ouvrir = vi.fn((s: { id: string }, cle: string) => s.id + cle);
    const ouvreur = creerOuvreur(ouvrir);
    ouvreur.lire(cent, 'une', 200);
    expect(ouvreur.lire(cent, 'deux', 200).fil[0]).toBe('m0deux');
  });
});
