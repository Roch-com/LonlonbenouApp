/**
 * Pôle ③ — corriger et supprimer.
 *
 * Trois propriétés : chacun des deux peut défaire ce qui est commun ; ce qui a
 * été supprimé ne revient pas ; et une surprise que l'autre ne voit pas répond,
 * quoi qu'on lui demande, comme un projet qui n'existe pas.
 */
import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import {
  COUPLE,
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';
import { creerServiceViePratique } from './viePratique.service.ts';
import { executerLesRappels } from '../rappels/planificateur.ts';

type Serveur = Awaited<ReturnType<typeof monterServeur>>;
type Methode = 'GET' | 'POST' | 'PUT' | 'DELETE';

const appel = (
  { app }: Serveur,
  qui: string,
  method: Methode,
  chemin: string,
  payload?: Record<string, unknown>,
  module = 'vie-pratique',
) =>
  app.inject({
    method,
    url: `/couples/${COUPLE_ID}/${module}${chemin}`,
    headers: entete(qui),
    ...(payload ? { payload } : {}),
  });

const vue = async (s: Serveur, qui = GAELLE) =>
  (await appel(s, qui, 'GET', '')).json();

const dans = (jours: number) =>
  new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10);

const projet = async (s: Serveur, corps: Record<string, unknown> = {}) =>
  (
    await appel(s, GAELLE, 'POST', '/projets', { titre: 'Un voyage', ...corps })
  ).json().projet.id as string;

const jalon = async (s: Serveur, projetId: string, titre: string) => {
  const r = await appel(s, GAELLE, 'POST', `/projets/${projetId}/jalons`, {
    titre,
  });
  return r.json().projet.jalons.at(-1).id as string;
};

const EVENEMENT = {
  titre: 'Dîner',
  categorie: 'a_deux',
  debut: `${dans(10)}T19:00:00`,
  journeeEntiere: false,
  rappelHeures: 24,
};

describe('un projet se corrige', () => {
  it('par l’autre aussi, champ par champ', async () => {
    const s = await monterServeur();
    const id = await projet(s, { intention: 'Souffler', categorie: 'voyage' });
    await jalon(s, id, 'Réserver');

    const r = await appel(s, ROCHAMBEAU, 'PUT', `/projets/${id}`, {
      titre: ' Lisbonne ',
      echeance: dans(90),
      categorie: null,
    });
    expect(r.statusCode).toBe(200);

    const [lu] = (await vue(s)).projets;
    expect(lu).toMatchObject({
      titre: 'Lisbonne',
      echeance: dans(90),
      intention: 'Souffler',
    });
    expect(lu.categorie).toBeUndefined();
    expect(lu.jalons).toHaveLength(1);
  });

  it('refuse un titre vide, une catégorie inventée, un jour qui n’existe pas', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    for (const corps of [
      { titre: '  ' },
      { categorie: 'jardin' },
      { echeance: '2027-02-31' },
    ]) {
      expect(
        (await appel(s, GAELLE, 'PUT', `/projets/${id}`, corps)).statusCode,
      ).toBe(400);
    }
  });

  it('se supprime avec ses étapes et son enveloppe', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    await jalon(s, id, 'Réserver');
    await appel(s, GAELLE, 'PUT', '/reglages', { actif: true }, 'finances');
    await appel(
      s,
      GAELLE,
      'PUT',
      `/budgets/${id}`,
      { montantScelle: 'm1.a.a' },
      'finances',
    );
    expect(await s.depot.finances.budgets(COUPLE_ID)).toHaveLength(1);

    expect(
      (await appel(s, ROCHAMBEAU, 'DELETE', `/projets/${id}`)).statusCode,
    ).toBe(204);
    expect((await vue(s)).projets).toEqual([]);
    expect(await s.depot.finances.budgets(COUPLE_ID)).toEqual([]);
    expect((await appel(s, GAELLE, 'DELETE', `/projets/${id}`)).statusCode).toBe(
      404,
    );
  });

  it('laisse intact le souvenir qui le citait', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    await s.depot.souvenirs.enregistrer(COUPLE_ID, {
      id: 's1',
      sorte: 'moment',
      jour: dans(-3),
      contenuScelle: 'm1.a.a',
      creePar: GAELLE,
      creeLe: new Date().toISOString(),
      photos: [],
    });
    await appel(s, GAELLE, 'DELETE', `/projets/${id}`);
    expect(await s.depot.souvenirs.parCouple(COUPLE_ID)).toHaveLength(1);
  });

  it('ne revient pas d’une correction arrivée après sa suppression', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    const [suppression, correction] = await Promise.all([
      appel(s, GAELLE, 'DELETE', `/projets/${id}`),
      appel(s, ROCHAMBEAU, 'PUT', `/projets/${id}`, { titre: 'Autre' }),
    ]);
    expect(suppression.statusCode).toBe(204);
    expect([200, 404]).toContain(correction.statusCode);
    expect((await vue(s)).projets).toEqual([]);
  });

  it('garde les deux étapes ajoutées au même moment', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    await Promise.all([
      appel(s, GAELLE, 'POST', `/projets/${id}/jalons`, { titre: 'A' }),
      appel(s, ROCHAMBEAU, 'POST', `/projets/${id}/jalons`, { titre: 'B' }),
    ]);
    expect((await vue(s)).projets[0].jalons).toHaveLength(2);
  });
});

describe('une étape se corrige', () => {
  it('se modifie, se déplace et se supprime', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    const a = await jalon(s, id, 'A');
    const b = await jalon(s, id, 'B');
    const racine = `/projets/${id}/jalons`;

    await appel(s, ROCHAMBEAU, 'PUT', `${racine}/${a}/contenu`, {
      titre: 'A bis',
      echeance: dans(5),
      assigneA: ROCHAMBEAU,
    });
    await appel(s, ROCHAMBEAU, 'PUT', `${racine}/${b}/rang`, { sens: 'haut' });
    let jalons = (await vue(s)).projets[0].jalons;
    expect(jalons.map((j: { titre: string }) => j.titre)).toEqual(['B', 'A bis']);
    expect(jalons[1]).toMatchObject({ echeance: dans(5), assigneA: ROCHAMBEAU });

    // `null` rend l'étape aux deux, et lui retire sa date.
    await appel(s, GAELLE, 'PUT', `${racine}/${a}/contenu`, {
      assigneA: null,
      echeance: null,
    });
    await appel(s, GAELLE, 'DELETE', `${racine}/${b}`);
    jalons = (await vue(s)).projets[0].jalons;
    expect(jalons).toHaveLength(1);
    expect(jalons[0].assigneA).toBeUndefined();
    expect(jalons[0].echeance).toBeUndefined();
    expect((await appel(s, GAELLE, 'DELETE', `${racine}/${b}`)).statusCode).toBe(
      404,
    );
  });

  it('refuse d’être confiée à quelqu’un d’autre que vous deux', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    const a = await jalon(s, id, 'A');
    const r = await appel(s, GAELLE, 'PUT', `/projets/${id}/jalons/${a}/contenu`, {
      assigneA: INTRUS,
    });
    expect(r.statusCode).toBe(400);
  });

  it('reste cochée quand les deux la cochent ensemble', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    const a = await jalon(s, id, 'A');
    for (const qui of [GAELLE, ROCHAMBEAU]) {
      await appel(s, qui, 'PUT', `/projets/${id}/jalons/${a}`, { fait: true });
    }
    expect((await vue(s)).projets[0].jalons[0].faitPar).toBe(GAELLE);
  });
});

describe('une surprise ne se trahit nulle part', () => {
  const surprise = async (s: Serveur) => {
    const id = await projet(s, { titre: 'Son cadeau', revelerLe: dans(30) });
    return { id, etape: await jalon(s, id, 'Commander') };
  };

  const essais = (id: string, etape: string) =>
    [
      ['PUT', `/projets/${id}`, { titre: 'X' }],
      ['PUT', `/projets/${id}`, { titre: '' }],
      ['PUT', `/projets/${id}`, { revelerLe: null }],
      ['PUT', `/projets/${id}/archive`, { archive: true }],
      ['POST', `/projets/${id}/jalons`, { titre: 'X' }],
      ['PUT', `/projets/${id}/jalons/${etape}`, undefined],
      ['PUT', `/projets/${id}/jalons/${etape}/contenu`, { titre: 'X' }],
      ['PUT', `/projets/${id}/jalons/${etape}/rang`, { sens: 'haut' }],
      ['DELETE', `/projets/${id}/jalons/${etape}`, undefined],
      ['DELETE', `/projets/${id}`, undefined],
    ] as const;

  it('répond à l’autre exactement comme un projet qui n’existe pas', async () => {
    const s = await monterServeur();
    const { id, etape } = await surprise(s);

    const vrais = essais(id, etape);
    const faux = essais('nulle-part', 'aucune');
    for (const [i, [methode, chemin, corps]] of vrais.entries()) {
      const reel = await appel(s, ROCHAMBEAU, methode, chemin, corps);
      const absent = await appel(s, ROCHAMBEAU, methode, faux[i]![1], corps);
      expect(reel.statusCode, `${methode} ${chemin}`).toBe(404);
      expect(reel.statusCode).toBe(absent.statusCode);
      expect(reel.body).toBe(absent.body);
    }

    // Et rien n'a bougé pour son auteur.
    const [intact] = (await vue(s, GAELLE)).projets;
    expect(intact.titre).toBe('Son cadeau');
    expect(intact.jalons).toHaveLength(1);
    expect(intact.jalons[0].faitLe).toBeUndefined();
  });

  it('ne laisse pas voir son enveloppe', async () => {
    const s = await monterServeur();
    const { id } = await surprise(s);
    const finances = (qui: string, m: Methode, chemin: string, corps?: object) =>
      appel(s, qui, m, chemin, corps as Record<string, unknown>, 'finances');
    await finances(GAELLE, 'PUT', '/reglages', { actif: true });
    const scelle = { montantScelle: 'm1.a.a' };
    expect(
      (await finances(GAELLE, 'PUT', `/budgets/${id}`, scelle)).statusCode,
    ).toBe(200);

    expect((await finances(ROCHAMBEAU, 'GET', '')).body).not.toContain(id);
    expect((await finances(GAELLE, 'GET', '')).json().budgets).toHaveLength(1);

    for (const [m, corps] of [
      ['PUT', scelle],
      ['DELETE', undefined],
    ] as const) {
      const reel = await finances(ROCHAMBEAU, m, `/budgets/${id}`, corps);
      const absent = await finances(ROCHAMBEAU, m, '/budgets/nulle-part', corps);
      expect(reel.statusCode).toBe(404);
      expect(reel.body).toBe(absent.body);
    }
  });

  it('ne réveille pas le téléphone de l’autre, à la différence du reste', async () => {
    const s = await monterServeur();
    const recus: string[] = [];
    s.canal.attacher(ROCHAMBEAU, {
      OPEN: 1,
      readyState: 1,
      send: (charge: string) => recus.push(charge),
      close: () => undefined,
    } as unknown as WebSocket);

    const { id, etape } = await surprise(s);
    await appel(s, GAELLE, 'PUT', `/projets/${id}`, { titre: 'Son vrai cadeau' });
    await appel(s, GAELLE, 'PUT', `/projets/${id}/jalons/${etape}`, { fait: true });
    await appel(s, GAELLE, 'DELETE', `/projets/${id}`);
    expect(recus).toEqual([]);

    await projet(s);
    expect(recus).toHaveLength(1);
    expect(JSON.parse(recus[0]!)).toEqual({
      sorte: 'vie_pratique',
      coupleId: COUPLE_ID,
    });
  });

  it('ne rappelle ses échéances qu’à son auteur', async () => {
    const s = await monterServeur();
    const { id, etape } = await surprise(s);
    await appel(s, GAELLE, 'PUT', `/projets/${id}/jalons/${etape}/contenu`, {
      echeance: dans(0),
    });
    await executerLesRappels(s.depot, s.expediteur);
    expect(await s.depot.notifications.journal(GAELLE)).toHaveLength(1);
    expect(await s.depot.notifications.journal(ROCHAMBEAU)).toEqual([]);
  });

  it('change de date, ou se dévoile plus tôt', async () => {
    const s = await monterServeur();
    const { id } = await surprise(s);
    await appel(s, GAELLE, 'PUT', `/projets/${id}`, { revelerLe: dans(60) });
    expect((await vue(s, ROCHAMBEAU)).projets).toEqual([]);

    await appel(s, GAELLE, 'PUT', `/projets/${id}`, { revelerLe: null });
    expect((await vue(s, ROCHAMBEAU)).projets).toHaveLength(1);
  });

  it('ne permet pas de cacher un projet déjà commun', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    const r = await appel(s, GAELLE, 'PUT', `/projets/${id}`, {
      revelerLe: dans(30),
    });
    expect(r.statusCode).toBe(400);
    expect((await vue(s, ROCHAMBEAU)).projets).toHaveLength(1);
  });
});

describe('un événement se corrige', () => {
  it('sur tous ses champs, par l’un ou l’autre', async () => {
    const s = await monterServeur();
    const id = (await appel(s, GAELLE, 'POST', '/evenements', EVENEMENT)).json()
      .evenement.id;
    const corps = {
      titre: 'Dîner chez Marta',
      categorie: 'famille',
      debut: dans(12),
      fin: dans(14),
      journeeEntiere: true,
      lieu: 'Lomé',
      note: 'Apporter le dessert',
      rappelHeures: 72,
      repetition: 'annee',
    };
    const r = await appel(s, ROCHAMBEAU, 'PUT', `/evenements/${id}`, corps);
    expect(r.statusCode).toBe(200);
    expect((await vue(s)).evenements).toEqual([
      expect.objectContaining({ id, creePar: GAELLE, ...corps }),
    ]);
  });

  it('refuse ce qui ne se relirait pas', async () => {
    const s = await monterServeur();
    const id = (await appel(s, GAELLE, 'POST', '/evenements', EVENEMENT)).json()
      .evenement.id;
    for (const corps of [
      { ...EVENEMENT, categorie: 'inconnue' },
      { ...EVENEMENT, repetition: 'jour' },
      { ...EVENEMENT, rappelHeures: 1.5 },
      { ...EVENEMENT, fin: `${dans(9)}T19:00:00` },
      { ...EVENEMENT, debut: '2027-02-31T19:00:00' },
    ]) {
      const r = await appel(s, GAELLE, 'PUT', `/evenements/${id}`, corps);
      expect(r.statusCode, JSON.stringify(corps)).toBe(400);
    }
  });

  it('ne revient pas après sa suppression', async () => {
    const s = await monterServeur();
    const id = (await appel(s, GAELLE, 'POST', '/evenements', EVENEMENT)).json()
      .evenement.id;
    await appel(s, ROCHAMBEAU, 'DELETE', `/evenements/${id}`);
    const r = await appel(s, GAELLE, 'PUT', `/evenements/${id}`, EVENEMENT);
    expect(r.statusCode).toBe(404);
    expect((await vue(s)).evenements).toEqual([]);
  });

  it('rappelle de nouveau s’il est déplacé après son rappel', async () => {
    const s = await monterServeur();
    const id = (await appel(s, GAELLE, 'POST', '/evenements', EVENEMENT)).json()
      .evenement.id;
    const veille = (jours: number) => new Date(`${dans(jours - 1)}T20:00:00.000Z`);
    const passer = async (quand: Date) =>
      (await executerLesRappels(s.depot, s.expediteur, quand)).rappelsEmis;

    expect(await passer(veille(10))).toBe(1);
    expect(await passer(veille(10))).toBe(0);
    await appel(s, GAELLE, 'PUT', `/evenements/${id}`, {
      ...EVENEMENT,
      debut: `${dans(20)}T19:00:00`,
    });
    expect(await passer(veille(10))).toBe(0);
    expect(await passer(veille(20))).toBe(1);
  });

  it('avance le réveil du serveur à l’heure du rappel', async () => {
    const { depot } = await monterServeur();
    const armes: number[] = [];
    const service = creerServiceViePratique(depot, (q) => armes.push(q.getTime()));
    const brouillon = { ...EVENEMENT, categorie: 'a_deux' as const };
    const cree = await service.ajouterEvenement(COUPLE_ID, GAELLE, brouillon);
    await service.modifierEvenement(COUPLE_ID, GAELLE, cree.valeur!.id, {
      ...brouillon,
      rappelHeures: 1,
    });
    const debut = Date.parse(EVENEMENT.debut);
    expect(armes).toEqual([debut - 24 * 3_600_000, debut - 3_600_000]);

    // Et un redémarrage la retrouve.
    const s = {
      depot,
      expediteur: { publier: async () => undefined },
    } as never as Serveur;
    const retrouves: number[] = [];
    await executerLesRappels(s.depot, s.expediteur, new Date(), (q) =>
      retrouves.push(q.getTime()),
    );
    expect(retrouves).toEqual([debut - 3_600_000]);
  });
});

describe('une sortie se corrige', () => {
  const envie = async (s: Serveur) =>
    (
      await appel(s, GAELLE, 'POST', '/initiatives', {
        titre: 'Un film',
        categorie: 'maison',
      })
    ).json().initiative.id as string;
  const agir = (s: Serveur, id: string, corps: Record<string, unknown>) =>
    appel(s, ROCHAMBEAU, 'PUT', `/initiatives/${id}`, corps);

  it('change de nom, de date, puis redevient une envie', async () => {
    const s = await monterServeur();
    const id = await envie(s);
    await agir(s, id, {
      action: 'modifier',
      titre: 'Un musée',
      categorie: 'culture',
    });
    await agir(s, id, { action: 'programmer', prevuePour: dans(3) });
    await agir(s, id, { action: 'programmer', prevuePour: dans(4) });
    expect((await vue(s)).initiatives[0]).toMatchObject({
      titre: 'Un musée',
      categorie: 'culture',
      etat: 'prevue',
      prevuePour: dans(4),
    });

    await agir(s, id, { action: 'deprogrammer' });
    const [lue] = (await vue(s)).initiatives;
    expect(lue.etat).toBe('idee');
    expect(lue.prevuePour).toBeUndefined();
  });

  it('une fois vécue, corrige son jour et son mot, ou se rouvre', async () => {
    const s = await monterServeur();
    const id = await envie(s);
    await agir(s, id, { action: 'programmer', prevuePour: dans(-2) });
    await agir(s, id, { action: 'vivre', souvenir: 'Bien' });
    await agir(s, id, {
      action: 'modifier',
      souvenir: 'Très bien',
      vecueLe: dans(-2),
    });
    let [lue] = (await vue(s)).initiatives;
    expect(lue.souvenir).toBe('Très bien');
    expect(lue.vecueLe.slice(0, 10)).toBe(dans(-2));

    expect(
      (await agir(s, id, { action: 'programmer', prevuePour: dans(5) })).statusCode,
    ).toBe(409);
    expect(
      (await agir(s, id, { action: 'modifier', vecueLe: dans(9) })).statusCode,
    ).toBe(400);

    await agir(s, id, { action: 'modifier', souvenir: null });
    await agir(s, id, { action: 'rouvrir' });
    [lue] = (await vue(s)).initiatives;
    expect(lue).toMatchObject({ etat: 'prevue', prevuePour: dans(-2) });
    expect(lue.souvenir).toBeUndefined();
    expect(lue.vecueLe).toBeUndefined();

    await appel(s, GAELLE, 'DELETE', `/initiatives/${id}`);
    expect((await agir(s, id, { action: 'deprogrammer' })).statusCode).toBe(404);
  });
});

describe('les accès', () => {
  it('ne touchent jamais à ce qui appartient à un autre couple', async () => {
    const s = await monterServeur();
    const modele = (await s.depot.couples.parId(COUPLE_ID))!;
    await s.depot.couples.enregistrer({
      ...modele,
      id: 'ailleurs',
      couple: {
        ...COUPLE,
        id: 'ailleurs',
        partenaires: [
          { id: 'x1', prenom: 'X', initiales: 'X' },
          { id: 'x2', prenom: 'Y', initiales: 'Y' },
        ],
      },
    });
    const service = creerServiceViePratique(s.depot);
    const p = (await service.creerProjet('ailleurs', 'x1', 'Chez eux')).valeur!;
    const e = (
      await service.ajouterEvenement('ailleurs', 'x1', {
        ...EVENEMENT,
        categorie: 'a_deux',
      })
    ).valeur!;
    const i = (
      await service.proposerInitiative('ailleurs', 'x1', 'Leur sortie', 'nature')
    ).valeur!;

    for (const [m, chemin, corps] of [
      ['PUT', `/projets/${p.id}`, { titre: 'X' }],
      ['DELETE', `/projets/${p.id}`, undefined],
      ['PUT', `/evenements/${e.id}`, EVENEMENT],
      ['DELETE', `/evenements/${e.id}`, undefined],
      ['PUT', `/initiatives/${i.id}`, { action: 'modifier', titre: 'X' }],
      ['DELETE', `/initiatives/${i.id}`, undefined],
    ] as const) {
      expect((await appel(s, GAELLE, m, chemin, corps)).statusCode, chemin).toBe(
        404,
      );
    }
    const intacte = (await service.lire('ailleurs', 'x1')).valeur!;
    expect(intacte.projets[0]!.titre).toBe('Chez eux');
    expect(intacte.evenements).toHaveLength(1);
    expect(intacte.initiatives).toHaveLength(1);
  });

  it('se ferment à un tiers, et après une dissociation', async () => {
    const s = await monterServeur();
    const id = await projet(s);
    expect(
      (await appel(s, INTRUS, 'PUT', `/projets/${id}`, { titre: 'X' })).statusCode,
    ).toBe(403);
    await s.services.dissociation.dissocier(COUPLE_ID, GAELLE);
    for (const [m, corps] of [
      ['PUT', { titre: 'X' }],
      ['DELETE', undefined],
    ] as const) {
      expect((await appel(s, GAELLE, m, `/projets/${id}`, corps)).statusCode).toBe(
        410,
      );
    }
  });
});
