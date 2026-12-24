/** Pôle ④ — le serveur rejoue `vuePartenaire` et ne rend jamais le brut. */
import { describe, expect, it } from 'vitest';
import { NIVEAUX_CYCLE, SYMPTOMES, TEXTE_RAPPEL_PRIVE } from '@lonlonbenu/shared';
import { executerLesRappels } from '../rappels/planificateur.ts';
import {
  COUPLE_ID,
  entete,
  GAELLE,
  INTRUS,
  monterServeur,
  ROCHAMBEAU,
} from '../../tests/aide.ts';

type App = Awaited<ReturnType<typeof monterServeur>>['app'];

/** Gaëlle porte le cycle ; Rochambeau est le partenaire. */
async function monterCycle(
  niveau?: string,
  /** Carnet vide : le cycle est déclaré, mais aucune règle n’est saisie. */
  options?: { sansRegles?: boolean },
) {
  const serveur = await monterServeur();
  const { app } = serveur;

  await app.inject({
    method: 'PUT',
    url: `/couples/${COUPLE_ID}/cycle/porteuse`,
    headers: entete(GAELLE),
    payload: { porteuseId: GAELLE },
  });

  // Un cycle démarré il y a quatre jours : phase menstruelle.
  const debut = new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10);
  if (!options?.sansRegles) {
    await app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/cycle/regles`,
      headers: entete(GAELLE),
      payload: { debutLe: debut },
    });

    await app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/cycle/symptomes`,
      headers: entete(GAELLE),
      payload: {
        date: debut,
        type: 'crampes',
        intensite: 3,
        note: 'nuit difficile',
      },
    });
  }

  if (niveau) {
    await app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/niveau`,
      headers: entete(GAELLE),
      payload: { niveau },
    });
  }

  return { ...serveur, debut };
}

const lire = (app: App, qui: string) =>
  app.inject({
    method: 'GET',
    url: `/couples/${COUPLE_ID}/cycle`,
    headers: entete(qui),
  });

describe('le brut ne quitte jamais le serveur', () => {
  it('ne laisse passer ni date, ni symptôme, ni jour de cycle, à aucun niveau', async () => {
    for (const niveau of ['aucun', 'discret', 'phases', 'complet']) {
      const { app } = await monterCycle(niveau);
      const vu = await lire(app, ROCHAMBEAU);

      expect(vu.statusCode).toBe(200);
      // La preuve la plus solide : rien de tout cela n'est dans le corps HTTP.
      expect(vu.body).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(vu.body).not.toContain('nuit difficile');
      expect(vu.body).not.toContain('jourDuCycle');
      expect(vu.body).not.toContain('prochainesRegles');
      for (const symptome of SYMPTOMES) {
        expect(vu.body).not.toContain(symptome.code);
        expect(vu.body).not.toContain(symptome.libelle);
      }
    }
  });

  it('ne nomme aucune phase au niveau discret', async () => {
    const { app } = await monterCycle('discret');
    const vu = await lire(app, ROCHAMBEAU);

    expect(vu.json()).toMatchObject({
      role: 'partenaire',
      vue: { niveau: 'discret', partage: true, jourAttentionne: true },
    });
    for (const niveau of NIVEAUX_CYCLE) {
      expect(vu.body).not.toContain(niveau.libelle);
    }
  });

  it('ne rend rien du tout au niveau « aucun »', async () => {
    const { app } = await monterCycle('aucun');
    const vu = await lire(app, ROCHAMBEAU);

    expect(vu.json().vue).toEqual({
      niveau: 'aucun',
      partage: false,
      raison: 'sans_partage',
    });
  });

  it('distingue « non déclaré » de « déclaré sans partage »', async () => {
    // Les deux ne montrent rien, mais confondre les deux ferait proposer au
    // partenaire de se déclarer alors que la personne concernée l’est déjà.
    const vierge = await monterServeur();
    expect((await lire(vierge.app, ROCHAMBEAU)).json().vue.raison).toBe(
      'non_declare',
    );

    const { app } = await monterCycle('aucun');
    expect((await lire(app, ROCHAMBEAU)).json().vue.raison).toBe('sans_partage');
  });

  it('dit « sans données » quand le partage est ouvert mais le carnet vide', async () => {
    const { app } = await monterCycle('phases', { sansRegles: true });
    const vu = await lire(app, ROCHAMBEAU);

    expect(vu.json().vue).toEqual({
      niveau: 'aucun',
      partage: false,
      raison: 'sans_donnees',
    });
  });

  it('rend la phase et des gestes concrets au niveau « phases »', async () => {
    const { app } = await monterCycle('phases');
    const vu = await lire(app, ROCHAMBEAU);
    const { vue } = vu.json();

    expect(vue.niveau).toBe('phases');
    expect(vue.phase).toBe('menstruelle');
    expect(vue.attentions.length).toBeGreaterThan(0);
    expect(vue.rappel).toContain('demandez-lui');
  });
});

describe('la personne concernée voit son cycle entier', () => {
  it('reçoit ses règles, ses symptômes et son état', async () => {
    const { app, debut } = await monterCycle('phases');
    const vu = await lire(app, GAELLE);
    const charge = vu.json();

    expect(charge.role).toBe('porteuse');
    expect(charge.regles[0].debutLe).toBe(debut);
    expect(charge.symptomes[0].type).toBe('crampes');
    expect(charge.etat.jourDuCycle).toBe(5);
    expect(charge.etat.phase).toBe('menstruelle');
  });
});

describe('une seule personne écrit', () => {
  const ecritures: [string, string, Record<string, unknown>][] = [
    ['PUT', 'niveau', { niveau: 'phases' }],
    ['POST', 'regles', { debutLe: '2026-01-01' }],
    ['POST', 'symptomes', { date: '2026-01-01', type: 'fatigue', intensite: 2 }],
  ];

  it('refuse toute écriture du partenaire', async () => {
    const { app } = await monterCycle('phases');

    for (const [methode, chemin, payload] of ecritures) {
      const reponse = await app.inject({
        method: methode as 'PUT' | 'POST',
        url: `/couples/${COUPLE_ID}/cycle/${chemin}`,
        headers: entete(ROCHAMBEAU),
        payload,
      });
      expect(reponse.statusCode).toBe(403);
      expect(reponse.json().motif).toBe('pas_la_porteuse');
    }
  });

  it('empêche le partenaire de se désigner porteur à la place de l’autre', async () => {
    const { app } = await monterCycle();
    const reponse = await app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/porteuse`,
      headers: entete(ROCHAMBEAU),
      payload: { porteuseId: ROCHAMBEAU },
    });

    expect(reponse.statusCode).toBe(403);
    expect(reponse.json().motif).toBe('pas_la_porteuse');
  });

  it('laisse la personne concernée changer de niveau à tout moment', async () => {
    const { app } = await monterCycle('phases');

    const redescente = await app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/niveau`,
      headers: entete(GAELLE),
      payload: { niveau: 'aucun' },
    });
    expect(redescente.statusCode).toBe(200);
    expect((await lire(app, ROCHAMBEAU)).json().vue.partage).toBe(false);
  });

  it('n’annonce rien au partenaire quand le niveau baisse', async () => {
    // Annoncer « elle en partage moins » transformerait un droit en dette.
    const { app, depot } = await monterCycle('phases');
    await app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/niveau`,
      headers: entete(GAELLE),
      payload: { niveau: 'aucun' },
    });

    expect(await depot.notifications.journal(ROCHAMBEAU)).toHaveLength(0);
  });
});

describe('niveaux et validation', () => {
  it('refuse un niveau inconnu', async () => {
    const { app } = await monterCycle();
    const reponse = await app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/niveau`,
      headers: entete(GAELLE),
      payload: { niveau: 'total' },
    });
    expect(reponse.statusCode).toBe(409);
    expect(reponse.json().motif).toBe('niveau_indisponible');
  });

  it('refuse une date mal formée ou une fin antérieure au début', async () => {
    const { app } = await monterCycle();

    for (const payload of [
      { debutLe: '01/02/2026' },
      { debutLe: '2026-02-10', finLe: '2026-02-01' },
    ]) {
      const reponse = await app.inject({
        method: 'POST',
        url: `/couples/${COUPLE_ID}/cycle/regles`,
        headers: entete(GAELLE),
        payload,
      });
      expect(reponse.statusCode).toBe(400);
    }
  });

  it('refuse d’écrire tant que personne n’est déclaré', async () => {
    const { app } = await monterServeur();
    const reponse = await app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/cycle/regles`,
      headers: entete(GAELLE),
      payload: { debutLe: '2026-02-10' },
    });
    expect(reponse.statusCode).toBe(409);
    expect(reponse.json().motif).toBe('cycle_non_declare');
  });

  it('rend la même absence aux deux quand rien n’est déclaré', async () => {
    const { app } = await monterServeur();
    for (const qui of [ROCHAMBEAU, GAELLE]) {
      expect((await lire(app, qui)).json().vue).toEqual({
        niveau: 'aucun',
        partage: false,
        raison: 'non_declare',
      });
    }
  });
});

describe('durée de cycle annoncée', () => {
  const definirDuree = (app: App, qui: string, duree: number | null) =>
    app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/duree`,
      headers: entete(qui),
      payload: { duree },
    });

  it('sert à la personne concernée et se relit', async () => {
    const { app } = await monterCycle('phases');
    expect((await definirDuree(app, GAELLE, 30)).statusCode).toBe(200);

    // La porteuse reçoit l'objet à plat ; seul le partenaire a un champ `vue`.
    const vu = await lire(app, GAELLE);
    expect(vu.json().dureeDeclaree).toBe(30);
  });

  it('refuse le partenaire, comme pour le niveau', async () => {
    // Elle décrit le corps de la personne concernée : l'autre n'a rien à y
    // écrire, même en étant membre du couple.
    const { app } = await monterCycle('phases');
    expect((await definirDuree(app, ROCHAMBEAU, 30)).statusCode).toBe(403);
  });

  it('refuse une durée aberrante', async () => {
    const { app } = await monterCycle('phases');
    for (const duree of [3, 400, 28.5]) {
      const reponse = await definirDuree(app, GAELLE, duree);
      expect(reponse.statusCode).toBe(400);
      expect(reponse.json().motif).toBe('donnees_invalides');
    }
  });

  it('rend la main au calcul observé sur null', async () => {
    const { app } = await monterCycle('phases');
    await definirDuree(app, GAELLE, 30);
    expect((await definirDuree(app, GAELLE, null)).statusCode).toBe(200);
    expect((await lire(app, GAELLE)).json().dureeDeclaree).toBeUndefined();
  });

  it('ne fuite pas la durée vers le partenaire', async () => {
    // Elle ne figure dans aucun niveau : `vuePartenaire` décide seule de la
    // forme, et la durée n'en fait pas partie.
    const { app } = await monterCycle('phases');
    await definirDuree(app, GAELLE, 30);

    const vu = await lire(app, ROCHAMBEAU);
    expect(vu.body).not.toContain('dureeDeclaree');
    // La projection ne porte que ce que le niveau autorise, rien de plus.
    expect(Object.keys(vu.json().vue).sort()).toEqual([
      'attentions',
      'lecture',
      'libellePhase',
      'niveau',
      'partage',
      'phase',
      'rappel',
      // Un texte général sur la phase, le même pour tout le monde.
      'reperes',
    ]);
  });
});

describe('mode « désir d’enfant »', () => {
  const definirDesir = (app: App, qui: string, actif: boolean) =>
    app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/desir-enfant`,
      headers: entete(qui),
      payload: { actif },
    });

  it('s’active et se relit chez la personne concernée', async () => {
    const { app } = await monterCycle('phases');
    expect((await definirDesir(app, GAELLE, true)).statusCode).toBe(200);
    expect((await lire(app, GAELLE)).json().desirEnfant).toBe(true);

    await definirDesir(app, GAELLE, false);
    expect((await lire(app, GAELLE)).json().desirEnfant).toBe(false);
  });

  it('refuse le partenaire, comme le niveau et la durée', async () => {
    // Ce réglage décrit un projet qui passe par le corps de la personne
    // concernée : l'autre n'a rien à y écrire, même membre du couple.
    const { app } = await monterCycle('phases');
    expect((await definirDesir(app, ROCHAMBEAU, true)).statusCode).toBe(403);
  });

  it('ne change rien à ce que voit le partenaire', async () => {
    // Un mode qui ouvrirait des informations supplémentaires à l'autre ferait
    // d'un projet commun une attente surveillée.
    const { app } = await monterCycle('phases');
    const avant = (await lire(app, ROCHAMBEAU)).json();
    await definirDesir(app, GAELLE, true);
    const apres = (await lire(app, ROCHAMBEAU)).json();

    expect(apres).toEqual(avant);
    expect((await lire(app, ROCHAMBEAU)).body).not.toContain('desirEnfant');
  });
});

describe('contrôles d’accès', () => {
  it('refuse un étranger au couple', async () => {
    const { app } = await monterCycle('phases');
    expect((await lire(app, INTRUS)).statusCode).toBe(403);
  });

  it('refuse sans jeton', async () => {
    const { app } = await monterCycle('phases');
    const reponse = await app.inject({
      method: 'GET',
      url: `/couples/${COUPLE_ID}/cycle`,
    });
    expect(reponse.statusCode).toBe(401);
  });

  it('ferme tout après dissociation, et efface les données', async () => {
    const { app, depot } = await monterCycle('phases');
    await app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/dissociation`,
      headers: entete(GAELLE),
    });

    expect((await lire(app, GAELLE)).statusCode).toBe(410);
    expect((await lire(app, ROCHAMBEAU)).statusCode).toBe(410);
    expect(await depot.cycle.regles(COUPLE_ID)).toHaveLength(0);
    expect(await depot.cycle.symptomes(COUPLE_ID)).toHaveLength(0);
    expect(await depot.cycle.partage(COUPLE_ID)).toBeUndefined();
  });
});

// ---------------------------------------------------------------- le carnet

const appel = (
  app: App,
  qui: string,
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  chemin: string,
  payload?: Record<string, unknown>,
) =>
  app.inject({
    method,
    url: `/couples/${COUPLE_ID}/${chemin}`,
    headers: entete(qui),
    ...(payload ? { payload } : {}),
  });

const ilYa = (jours: number) =>
  new Date(Date.now() - jours * 86_400_000).toISOString().slice(0, 10);

describe('dates saisies', () => {
  it('refuse une date à venir et un jour qui n’existe pas', async () => {
    const { app } = await monterCycle();

    const future = await appel(app, GAELLE, 'POST', 'cycle/regles', {
      debutLe: ilYa(-5),
    });
    expect(future.statusCode).toBe(400);
    expect(future.json().motif).toBe('date_future');

    for (const debutLe of ['2026-02-31', '2026-13-01', '0000-01-01']) {
      const reponse = await appel(app, GAELLE, 'POST', 'cycle/regles', { debutLe });
      expect(reponse.statusCode).toBe(400);
    }
  });

  it('refuse deux périodes qui se recouvrent, et une période sans fin plausible', async () => {
    const { app } = await monterCycle();
    await appel(app, GAELLE, 'POST', 'cycle/regles', {
      debutLe: ilYa(40),
      finLe: ilYa(36),
    });

    const recouvre = await appel(app, GAELLE, 'POST', 'cycle/regles', {
      debutLe: ilYa(38),
    });
    expect(recouvre.statusCode).toBe(409);
    expect(recouvre.json().motif).toBe('regles_en_double');

    const longue = await appel(app, GAELLE, 'POST', 'cycle/regles', {
      debutLe: ilYa(90),
      finLe: ilYa(60),
    });
    expect(longue.json().motif).toBe('regles_trop_longues');
  });

  it('complète la fin sans créer de doublon, et ne l’efface pas en ressaisissant', async () => {
    const { app, debut } = await monterCycle();
    await appel(app, GAELLE, 'POST', 'cycle/regles', {
      debutLe: debut,
      finLe: ilYa(1),
    });
    await appel(app, GAELLE, 'POST', 'cycle/regles', { debutLe: debut });

    const { regles, etat } = (await lire(app, GAELLE)).json();
    expect(regles).toHaveLength(1);
    expect(regles[0].finLe).toBe(ilYa(1));
    expect(etat.estimations.dureeRegles).toBe(4);
  });

  it('corrige une entrée, premier jour compris', async () => {
    const { app } = await monterCycle();
    const id = (await lire(app, GAELLE)).json().regles[0].id;

    const reponse = await appel(app, GAELLE, 'PUT', `cycle/regles/${id}`, {
      debutLe: ilYa(6),
      finLe: ilYa(2),
    });
    expect(reponse.statusCode).toBe(200);

    const { regles } = (await lire(app, GAELLE)).json();
    expect(regles).toHaveLength(1);
    expect(regles[0]).toMatchObject({ debutLe: ilYa(6), finLe: ilYa(2) });

    // Une fin absente retire la fin.
    await appel(app, GAELLE, 'PUT', `cycle/regles/${regles[0].id}`, {
      debutLe: ilYa(6),
      finLe: null,
    });
    expect((await lire(app, GAELLE)).json().regles[0].finLe).toBeUndefined();
  });
});

describe('journée notée', () => {
  const journee = {
    energie: 1,
    humeur: 'sensible',
    flux: 3,
    testOvulation: 'negatif',
  };
  const noter = (app: App, qui: string, corps: Record<string, unknown>, jour = 0) =>
    appel(app, qui, 'PUT', `cycle/journees/${ilYa(jour)}`, corps);

  it('se relit en entier chez la personne concernée, puis s’efface', async () => {
    const { app } = await monterCycle();
    expect((await noter(app, GAELLE, journee)).statusCode).toBe(200);
    expect((await lire(app, GAELLE)).json().journees).toEqual([
      { date: ilYa(0), ...journee },
    ]);

    await noter(app, GAELLE, {});
    expect((await lire(app, GAELLE)).json().journees).toEqual([]);
  });

  it('refuse le partenaire et les valeurs inconnues', async () => {
    const { app } = await monterCycle();
    expect((await noter(app, ROCHAMBEAU, journee)).statusCode).toBe(403);
    for (const corps of [{ energie: 9 }, { humeur: 'x' }, { testOvulation: 'x' }]) {
      expect((await noter(app, GAELLE, corps)).statusCode).toBe(400);
    }
  });

  it('ne montre au partenaire que l’énergie et l’humeur, au seul niveau 3', async () => {
    const { app } = await monterCycle('phases');
    await noter(app, GAELLE, journee);
    expect((await lire(app, ROCHAMBEAU)).body).not.toContain('ressenti');

    await appel(app, GAELLE, 'PUT', 'cycle/niveau', { niveau: 'complet' });
    const vu = await lire(app, ROCHAMBEAU);
    expect(vu.json().vue.ressenti).toEqual({
      energie: 'Basse',
      humeur: 'Sensible',
    });
    expect(vu.body).not.toMatch(/flux|testOvulation|negatif|\d{4}-\d{2}-\d{2}/);
  });

  it('ne montre jamais le ressenti d’un autre jour', async () => {
    const { app } = await monterCycle('complet');
    await noter(app, GAELLE, journee, 2);
    expect((await lire(app, ROCHAMBEAU)).body).not.toContain('ressenti');
  });
});

describe('se déclarer, s’arrêter', () => {
  it('ne perd aucun réglage en se redéclarant', async () => {
    const { app } = await monterCycle('phases');
    await appel(app, GAELLE, 'PUT', 'cycle/duree', { duree: 31 });
    await appel(app, GAELLE, 'PUT', 'cycle/desir-enfant', { actif: true });
    await appel(app, GAELLE, 'PUT', 'cycle/porteuse', { porteuseId: GAELLE });

    expect((await lire(app, GAELLE)).json()).toMatchObject({
      niveau: 'phases',
      dureeDeclaree: 31,
      desirEnfant: true,
    });
  });

  it('ne laisse désigner personne d’autre que soi', async () => {
    // Avant toute déclaration, l'autre déciderait à sa place ; après, le
    // carnet entier changerait de mains.
    const { app } = await monterServeur();
    const designe = (qui: string, porteuseId: string) =>
      appel(app, qui, 'PUT', 'cycle/porteuse', { porteuseId });

    expect((await designe(ROCHAMBEAU, GAELLE)).statusCode).toBe(403);
    expect((await designe(GAELLE, GAELLE)).statusCode).toBe(200);
    expect((await designe(GAELLE, ROCHAMBEAU)).statusCode).toBe(403);
  });

  it('efface tout à l’arrêt, sans rien annoncer à l’autre', async () => {
    const { app, depot } = await monterCycle('phases');
    await appel(app, GAELLE, 'PUT', `cycle/journees/${ilYa(0)}`, { energie: 2 });

    expect((await appel(app, ROCHAMBEAU, 'DELETE', 'cycle')).statusCode).toBe(403);
    expect((await appel(app, GAELLE, 'DELETE', 'cycle')).statusCode).toBe(204);

    expect(await depot.cycle.partage(COUPLE_ID)).toBeUndefined();
    expect(await depot.cycle.regles(COUPLE_ID)).toHaveLength(0);
    expect(await depot.cycle.symptomes(COUPLE_ID)).toHaveLength(0);
    expect(await depot.cycle.journees(COUPLE_ID)).toHaveLength(0);
    expect(await depot.notifications.journal(ROCHAMBEAU)).toHaveLength(0);
  });
});

describe('le mode « désir d’enfant » ne fuit par aucun autre module', () => {
  it('ne recommande le parcours qu’à la personne qui l’a activé', async () => {
    const { app } = await monterCycle('complet');
    await appel(app, GAELLE, 'PUT', 'cycle/desir-enfant', { actif: true });

    const chezElle = (await appel(app, GAELLE, 'GET', 'parcours')).json();
    expect(chezElle.recommandation.parcours.theme).toBe('desir_enfant');

    const chezLui = (await appel(app, ROCHAMBEAU, 'GET', 'parcours')).json();
    expect(chezLui.recommandation).toBeNull();
    expect(JSON.stringify(chezLui)).not.toContain('activé le mode');
  });
});

describe('rappels privés', () => {
  /** Règles attendues dans deux jours. */
  async function monterRappels(actif: boolean) {
    const serveur = await monterCycle('phases', { sansRegles: true });
    await appel(serveur.app, GAELLE, 'POST', 'cycle/regles', { debutLe: ilYa(26) });
    if (actif) {
      await appel(serveur.app, GAELLE, 'PUT', 'cycle/rappels', { actif: true });
    }
    return serveur;
  }

  it('ne partent que sur demande', async () => {
    const { depot, expediteur } = await monterRappels(false);
    expect((await executerLesRappels(depot, expediteur)).rappelsEmis).toBe(0);
  });

  it('n’arrivent qu’à la personne concernée, une fois, sans rien nommer', async () => {
    const { app, depot, expediteur } = await monterRappels(true);
    await executerLesRappels(depot, expediteur);
    await executerLesRappels(depot, expediteur);

    const journal = await depot.notifications.journal(GAELLE);
    expect(journal.map((n) => n.texte)).toEqual([TEXTE_RAPPEL_PRIVE]);
    expect(TEXTE_RAPPEL_PRIVE).not.toMatch(/cycle|règles|fertil|ovul/i);
    expect(await depot.notifications.journal(ROCHAMBEAU)).toHaveLength(0);

    // Et le réglage lui-même reste invisible de l'autre.
    expect((await lire(app, ROCHAMBEAU)).body).not.toContain('rappels');
  });

  it('ne laissent aucune date derrière eux', async () => {
    const { depot, expediteur } = await monterRappels(true);
    await executerLesRappels(depot, expediteur);
    const cles = await depot.viePratique.rappelsEmis(COUPLE_ID);
    expect(cles).toHaveLength(1);
    expect(cles.join()).not.toContain(ilYa(26));
  });
});

describe('ce qu’elle ouvre en plus du niveau', () => {
  const ouvrir = (app: App, qui: string, ouverture: string, actif = true) =>
    app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/ouvertures/${ouverture}`,
      headers: entete(qui),
      payload: { actif },
    });
  const details = async (app: App) =>
    (await lire(app, ROCHAMBEAU)).json().vue.details;

  it('ne montre rien de plus tant qu’elle n’a rien ouvert', async () => {
    const { app } = await monterCycle('complet');
    expect(await details(app)).toBeUndefined();
    expect((await lire(app, GAELLE)).json().ouvertures).toEqual([]);
  });

  it('refuse le partenaire, l’inconnu et un niveau trop bas', async () => {
    const { app } = await monterCycle('phases');
    expect((await ouvrir(app, ROCHAMBEAU, 'dates')).statusCode).toBe(403);
    expect((await ouvrir(app, INTRUS, 'dates')).statusCode).toBe(403);
    expect((await ouvrir(app, GAELLE, 'notes')).statusCode).toBe(400);
    expect(await details(app)).toBeUndefined();

    const discret = await monterCycle('discret');
    expect((await ouvrir(discret.app, GAELLE, 'dates')).statusCode).toBe(409);
  });

  it('ouvre et referme chaque chose, sans rien annoncer', async () => {
    const { app, depot } = await monterCycle('phases');
    for (const code of ['dates', 'fertilite']) {
      expect((await ouvrir(app, GAELLE, code)).statusCode).toBe(200);
      expect(Object.keys(await details(app))).toEqual([code]);
      await ouvrir(app, GAELLE, code, false);
      expect(await details(app)).toBeUndefined();
    }
    expect(await depot.notifications.journal(ROCHAMBEAU)).toHaveLength(0);
  });

  it('rend ses symptômes et son envie du jour, jamais ses notes', async () => {
    const { app } = await monterCycle('phases');
    const jour = new Date().toISOString().slice(0, 10);
    await app.inject({
      method: 'POST',
      url: `/couples/${COUPLE_ID}/cycle/symptomes`,
      headers: entete(GAELLE),
      payload: { date: jour, type: 'fatigue', intensite: 1, note: 'mot-prive' },
    });
    const note = await app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/journees/${jour}`,
      headers: entete(GAELLE),
      payload: { intimite: 'repos', flux: 2 },
    });
    expect(note.statusCode).toBe(200);
    expect(await details(app)).toBeUndefined();

    await ouvrir(app, GAELLE, 'symptomes');
    await ouvrir(app, GAELLE, 'intimite');
    const vu = await lire(app, ROCHAMBEAU);
    expect(vu.json().vue.details).toEqual({
      symptomes: [{ libelle: 'Fatigue', intensite: 'Léger' }],
      intimite: { code: 'repos', libelle: 'Pas aujourd’hui' },
    });
    expect(vu.body).not.toContain('mot-prive');
    expect(vu.body).not.toContain('flux');
  });

  it('referme tout quand elle redescend de niveau', async () => {
    const { app } = await monterCycle('phases');
    await ouvrir(app, GAELLE, 'dates');
    for (const niveau of ['discret', 'phases']) {
      await app.inject({
        method: 'PUT',
        url: `/couples/${COUPLE_ID}/cycle/niveau`,
        headers: entete(GAELLE),
        payload: { niveau },
      });
    }
    expect(await details(app)).toBeUndefined();
  });

  it('refuse une envie inconnue', async () => {
    const { app } = await monterCycle('phases');
    const r = await app.inject({
      method: 'PUT',
      url: `/couples/${COUPLE_ID}/cycle/journees/${new Date().toISOString().slice(0, 10)}`,
      headers: entete(GAELLE),
      payload: { intimite: 'devoir' },
    });
    expect(r.statusCode).toBe(400);
  });
});
