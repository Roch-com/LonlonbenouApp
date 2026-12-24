import { describe, expect, it } from 'vitest';
import {
  AVERTISSEMENT_MEDICAL,
  basculerOuvertureCycle,
  definirNiveauCycle,
  OUVERTURES_CYCLE,
  PHASES,
  RAPPEL_AU_PARTENAIRE,
  SYMPTOMES,
  type JourneeCycle,
  type NiveauCycle,
  type OuvertureCycle,
  type PartageCycle,
  type Regles,
} from '../types/cycle';
import { etatDuCycle } from './calcul';
import { RESERVE_FERTILITE_PARTENAIRE, vuePartenaire } from './partenaire';

const MAINTENANT = '2026-03-15T12:00:00.000Z';

const regles = (debutLe: string): Regles => ({
  id: debutLe,
  debutLe,
  saisiLe: `${debutLe}T08:00:00.000Z`,
});

/** Cycle de 28 jours démarré le 15 mars : jour 1, phase menstruelle. */
const etatMenstruel = etatDuCycle([regles('2026-03-15')], MAINTENANT);
/** Jour 10 : phase folliculaire. */
const etatFolliculaire = etatDuCycle([regles('2026-03-06')], MAINTENANT);

const TOUS_NIVEAUX: NiveauCycle[] = ['aucun', 'discret', 'phases', 'complet'];

describe('respect strict du niveau', () => {
  it('ne laisse rien filtrer au niveau « aucun »', () => {
    const vue = vuePartenaire(etatMenstruel, 'aucun');
    expect(vue.partage).toBe(false);
    expect(JSON.stringify(vue)).not.toContain('menstruelle');
  });

  it('ne rend rien non plus quand il n’y a aucune donnée', () => {
    expect(vuePartenaire(undefined, 'phases').partage).toBe(false);
  });

  it('dit pourquoi il n’y a rien, sans jamais en dire plus', () => {
    // Ne rien montrer est correct ; laisser croire que le module n’est pas
    // configuré alors qu’il l’est ne l’est pas.
    expect(vuePartenaire(etatMenstruel, 'aucun', false)).toEqual({
      niveau: 'aucun',
      partage: false,
      raison: 'non_declare',
    });
    expect(vuePartenaire(etatMenstruel, 'aucun')).toEqual({
      niveau: 'aucun',
      partage: false,
      raison: 'sans_partage',
    });
    expect(vuePartenaire(undefined, 'phases')).toEqual({
      niveau: 'aucun',
      partage: false,
      raison: 'sans_donnees',
    });
  });

  it('ne décrit l’absence par aucune donnée du cycle', () => {
    // La raison est un mot fixe : trois valeurs possibles, et rien qui vienne
    // de l’état réel. Un « sans_donnees » ne doit pas trahir une phase.
    for (const vue of [
      vuePartenaire(etatMenstruel, 'aucun', false),
      vuePartenaire(etatMenstruel, 'aucun'),
    ]) {
      const contenu = JSON.stringify(vue);
      expect(contenu).not.toContain('menstruelle');
      expect(Object.keys(vue).sort()).toEqual(['niveau', 'partage', 'raison']);
    }
  });

  it('ne nomme aucune phase au niveau discret', () => {
    const vue = vuePartenaire(etatMenstruel, 'discret');
    const contenu = JSON.stringify(vue);

    for (const phase of PHASES) {
      expect(contenu).not.toContain(phase.code);
      expect(contenu).not.toContain(phase.libelle);
    }
  });

  it('n’allume son signal que sur les jours qui le méritent', () => {
    const pendantLesRegles = vuePartenaire(etatMenstruel, 'discret');
    const enPleinCycle = vuePartenaire(etatFolliculaire, 'discret');

    expect(pendantLesRegles).toMatchObject({ jourAttentionne: true });
    expect(enPleinCycle).toMatchObject({ jourAttentionne: false });
  });

  it('donne la phase et des gestes concrets au niveau « phases »', () => {
    const vue = vuePartenaire(etatFolliculaire, 'phases');
    expect(vue).toMatchObject({ niveau: 'phases', phase: 'folliculaire' });
    if (vue.niveau === 'phases') {
      expect(vue.attentions.length).toBeGreaterThan(0);
    }
  });

  const journee: JourneeCycle = {
    date: '2026-03-15',
    energie: 1,
    humeur: 'sensible',
    flux: 3,
    testOvulation: 'positif',
  };

  it('n’ajoute au niveau 3 que l’énergie et l’humeur du jour', () => {
    const complet = vuePartenaire(etatFolliculaire, 'complet', true, journee);
    const phases = vuePartenaire(etatFolliculaire, 'phases');

    expect(complet).toEqual({
      ...phases,
      niveau: 'complet',
      ressenti: { energie: 'Basse', humeur: 'Sensible' },
    });
    // Ni le flux, ni le test, ni la date de la journée.
    expect(JSON.stringify(complet)).not.toMatch(/flux|test|positif|Abondant|2026/i);
  });

  it('ne laisse passer aucun ressenti en dessous du niveau 3', () => {
    for (const niveau of ['aucun', 'discret', 'phases'] as const) {
      const contenu = JSON.stringify(
        vuePartenaire(etatFolliculaire, niveau, true, journee),
      );
      expect(contenu).not.toMatch(/ressenti|Basse|Sensible/);
    }
  });

  it('ne signale pas un ressenti absent comme un vide à combler', () => {
    const vue = vuePartenaire(etatFolliculaire, 'complet', true, undefined);
    expect(vue).not.toHaveProperty('ressenti');
  });
});

describe('rien de personnel ne sort, quel que soit le niveau', () => {
  it('ne laisse jamais passer un symptôme ni une date', () => {
    for (const niveau of TOUS_NIVEAUX) {
      const contenu = JSON.stringify(vuePartenaire(etatMenstruel, niveau));

      for (const symptome of SYMPTOMES) {
        expect(contenu).not.toContain(symptome.libelle);
        expect(contenu).not.toContain(symptome.code);
      }
      // Aucune date, ni saisie ni prévue.
      expect(contenu).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      // Ni le jour du cycle, qui reconstituerait les dates.
      expect(contenu).not.toContain('jourDuCycle');
    }
  });
});

describe('ce qu’elle ouvre en plus du niveau', () => {
  const journee: JourneeCycle = {
    date: '2026-03-15',
    flux: 3,
    testOvulation: 'positif',
    intimite: 'tendresse',
  };
  const voir = (
    ouvertures: OuvertureCycle[],
    niveau: NiveauCycle = 'phases',
    etat = etatFolliculaire,
  ) =>
    vuePartenaire(etat, niveau, true, journee, {
      ouvertures,
      symptomes: [
        {
          id: 's1',
          date: '2026-03-15',
          type: 'crampes',
          intensite: 2,
          note: 'note-privee',
        },
        { id: 's2', date: '2026-03-14', type: 'fatigue', intensite: 1 },
      ],
      jour: '2026-03-15',
    });
  const details = (vue: ReturnType<typeof voir>) =>
    'details' in vue ? vue.details : undefined;

  it('n’ajoute rien tant qu’elle n’a rien ouvert', () => {
    expect(voir([])).toEqual(vuePartenaire(etatFolliculaire, 'phases'));
  });

  it('n’ouvre que ce qui est demandé, une chose à la fois', () => {
    for (const { code } of OUVERTURES_CYCLE) {
      expect(Object.keys(details(voir([code])) ?? {})).toEqual([code]);
    }
  });

  it('ignore toute ouverture en dessous du niveau « phases »', () => {
    const toutes = OUVERTURES_CYCLE.map((o) => o.code);
    expect(voir(toutes, 'aucun')).toEqual(vuePartenaire(etatFolliculaire, 'aucun'));
    expect(voir(toutes, 'discret')).toEqual(
      vuePartenaire(etatFolliculaire, 'discret'),
    );
  });

  it('ne laisse jamais sortir une note, le flux ou un test', () => {
    const contenu = JSON.stringify(voir(OUVERTURES_CYCLE.map((o) => o.code)));
    expect(contenu).not.toMatch(/note-privee|flux|testOvulation|positif/);
  });

  it('ne montre que les symptômes du jour même', () => {
    expect(details(voir(['symptomes']))?.symptomes).toEqual([
      { libelle: 'Crampes', intensite: 'Moyen' },
    ]);
  });

  it('dit les prochaines règles en fourchette', () => {
    const dates = details(voir(['dates']))?.dates;
    expect(dates?.jourDuCycle).toBe(10);
    expect(dates!.prochainesRegles.debut < dates!.prochainesRegles.fin).toBe(true);
    expect(dates?.phases.filter((p) => p.enCours)).toHaveLength(1);
    // Les dates n'emportent pas la fertilité avec elles.
    expect(JSON.stringify(dates)).not.toContain('possibilite');
  });

  it('accompagne toujours la fertilité de sa réserve, et jamais d’un feu vert', () => {
    for (const etat of [etatMenstruel, etatFolliculaire]) {
      const fertilite = details(voir(['fertilite'], 'phases', etat))?.fertilite;
      expect(fertilite?.reserve).toBe(RESERVE_FERTILITE_PARTENAIRE);
      expect(fertilite?.lecture).not.toMatch(/sans risque|sûr|nulle/i);
    }
    expect(RESERVE_FERTILITE_PARTENAIRE).toContain('contraception');
  });

  it('annonce la fenêtre suivante quand celle du cycle est passée', () => {
    const jour25 = etatDuCycle([regles('2026-02-19')], MAINTENANT);
    const fertilite = details(voir(['fertilite'], 'phases', jour25))?.fertilite;
    expect(fertilite?.position).toBe('apres');
    expect(fertilite!.fenetre.debut > '2026-03-15').toBe(true);
  });

  it('ne devine jamais une envie qu’elle n’a pas dite', () => {
    const vue = vuePartenaire(etatFolliculaire, 'complet', true, undefined, {
      ouvertures: ['intimite'],
      symptomes: [],
      jour: '2026-03-15',
    });
    expect(vue).not.toHaveProperty('details');
  });

  const partage: PartageCycle = { porteuseId: 'g', niveau: 'phases', majLe: '' };

  it('n’appartient qu’à elle', () => {
    expect(() => basculerOuvertureCycle(partage, 'r', 'dates', true)).toThrow();
    const ouvert = basculerOuvertureCycle(partage, 'g', 'dates', true);
    expect(ouvert.ouvertures).toEqual(['dates']);
    expect(basculerOuvertureCycle(ouvert, 'g', 'dates', false).ouvertures).toEqual(
      [],
    );
  });

  it('se referme quand le niveau redescend, et ne se rouvre pas seule', () => {
    const ouvert = basculerOuvertureCycle(partage, 'g', 'dates', true);
    const ferme = definirNiveauCycle(ouvert, 'g', 'discret');
    expect(definirNiveauCycle(ferme, 'g', 'complet').ouvertures).toEqual([]);
  });
});

describe('langage d’accompagnement, jamais clinique', () => {
  const vocabulaireClinique = [
    'symptôme',
    'diagnostic',
    'traitement',
    'pathologi',
    'trouble',
    'hormone',
    'fertil',
    'syndrome',
    'prémenstruel',
    'sécrétion',
    'muqueuse',
  ];

  const interpretations = [
    'irritab',
    'susceptible',
    'à cause de',
    'c’est normal qu’',
    'elle sera',
    'son humeur',
    'ses sautes',
  ];

  const textesPartenaire = [
    ...PHASES.map((p) => p.lecturePartenaire),
    ...PHASES.flatMap((p) => [...p.attentions, p.frequent, p.aDeux]),
    RAPPEL_AU_PARTENAIRE,
  ];

  it('n’emploie aucun terme clinique', () => {
    for (const texte of textesPartenaire) {
      for (const terme of vocabulaireClinique) {
        expect(texte.toLowerCase()).not.toContain(terme);
      }
    }
  });

  it('n’interprète jamais son comportement', () => {
    for (const texte of textesPartenaire) {
      for (const terme of interpretations) {
        expect(texte.toLowerCase()).not.toContain(terme);
      }
    }
  });

  it('parle des jours, pas de la personne', () => {
    // Aucune lecture ne prétend dire comment elle va : le sujet grammatical
    // est la période, jamais elle.
    for (const phase of PHASES) {
      expect(phase.lecturePartenaire.toLowerCase()).not.toContain('elle');
    }
  });

  it('propose des gestes, pas des explications', () => {
    for (const phase of PHASES) {
      expect(phase.attentions.length).toBeGreaterThan(0);
      for (const attention of phase.attentions) {
        expect(attention.toLowerCase()).not.toContain('parce que');
      }
    }
  });

  it('rappelle au partenaire de ne rien attribuer au cycle', () => {
    expect(RAPPEL_AU_PARTENAIRE).toContain('demandez-lui');
    expect(RAPPEL_AU_PARTENAIRE.toLowerCase()).toContain('jamais');
  });

  it('accompagne toujours la vue partagée de ce rappel', () => {
    for (const niveau of ['discret', 'phases'] as const) {
      const vue = vuePartenaire(etatMenstruel, niveau);
      expect(vue.partage && vue.rappel).toBe(RAPPEL_AU_PARTENAIRE);
    }
  });
});

describe('avertissement destiné à la personne concernée', () => {
  it('dit clairement que ce n’est ni médical ni contraceptif', () => {
    const texte = AVERTISSEMENT_MEDICAL.toLowerCase();
    expect(texte).toContain('estimations');
    expect(texte).toContain('avis médical');
    expect(texte).toContain('contraception');
  });
});
