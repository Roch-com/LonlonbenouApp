/**
 * Pôle ④ — Ce que le partenaire voit, selon le niveau choisi par la personne
 * concernée. **Seule porte de lecture côté partenaire** : aucun écran ne lit
 * l'état du cycle directement.
 *
 * Le niveau n'est pas un filtre d'affichage posé après coup, c'est ce qui
 * détermine la forme même de l'objet rendu. Un niveau `discret` ne renvoie
 * aucun champ de phase : il n'y a rien à oublier de masquer.
 *
 * Ne sortent jamais d'ici, quoi qu'il arrive : les notes personnelles, le flux,
 * les tests d'ovulation, les rappels et le mode désir d'enfant.
 *
 * Les dates, la fertilité, les symptômes du jour et l'envie d'intimité ne
 * sortent que si la personne concernée a ouvert **chacun** d'eux
 * (`OUVERTURES_CYCLE`), et seulement à partir du niveau « phases ».
 *
 * Le niveau `complet` ajoute au niveau 2 **deux champs et deux seulement** :
 * l'énergie et l'humeur que la personne concernée a notées pour le jour même.
 * Ils sont recopiés un par un, jamais par étalement de l'objet : un champ
 * ajouté demain à `JourneeCycle` ne partira pas tout seul chez le partenaire.
 */

import { joursEntre } from '../temps/jours';
import {
  definitionPhase,
  definitionSymptome,
  ENERGIES,
  ENVIES_INTIMES,
  HUMEURS_CYCLE,
  INTENSITES,
  RAPPEL_AU_PARTENAIRE,
  type CodePhase,
  type EnvieIntime,
  type JourneeCycle,
  type NiveauCycle,
  type OuvertureCycle,
  type Symptome,
} from '../types/cycle';
import type { EtatCycle } from './calcul';
import {
  fenetreFertile,
  lectureFertilite,
  phasesDatees,
  possibiliteLe,
  type Possibilite,
  type PositionFenetre,
} from './fertilite';

/**
 * Pourquoi il n’y a rien à montrer. Sans cette précision, le niveau `aucun`
 * confond trois situations que le partenaire doit pouvoir distinguer :
 * personne ne suit de cycle ici, la personne concernée n’en partage rien, ou
 * elle en partage mais n’a encore rien saisi. Les confondre laisse croire que
 * le module n’est pas configuré alors qu’il l’est, et conduit à proposer à
 * l’autre de se déclarer à la place de la personne concernée.
 *
 * Le dire n’est pas une entorse à la règle du pôle : le niveau courant a
 * toujours été lisible par les deux, précisément pour que personne ne croie
 * voir plus qu’il ne voit. On ne cache pas l’état, on ne commente pas les
 * changements — ce sont deux choses différentes.
 */
export type RaisonSansPartage =
  /** Personne n’a déclaré suivre un cycle dans ce couple. */
  | 'non_declare'
  /** Le cycle est suivi ; le niveau de partage est resté à `aucun`. */
  | 'sans_partage'
  /** Le niveau autorise un partage, mais aucune règle n’est encore saisie. */
  | 'sans_donnees';

/** Affichée avec la fertilité, toujours : elle ne doit jamais servir de feu vert. */
export const RESERVE_FERTILITE_PARTENAIRE =
  'Une estimation : aucun jour n’est sans risque de grossesse. Ne remplace ni une contraception, ni un avis médical.';

/** Ce que la personne concernée a ouvert. Un champ absent n'est pas ouvert. */
export interface DetailsOuverts {
  dates?: {
    jourDuCycle: number;
    dureeCycle: number;
    /** Une fourchette, jamais un jour seul. */
    prochainesRegles: { debut: string; fin: string };
    /** La fourchette est derrière nous. Constat, sans interprétation. */
    estimationDepassee: boolean;
    phases: {
      phase: CodePhase;
      libelle: string;
      debut: string;
      fin: string;
      enCours: boolean;
    }[];
  };
  fertilite?: {
    possibilite: Possibilite;
    position: PositionFenetre;
    /** La fenêtre en cours ou à venir ; celle du cycle suivant une fois passée. */
    fenetre: { debut: string; fin: string };
    lecture: string;
    reserve: string;
  };
  /** Symptômes notés pour aujourd'hui, sans les notes. */
  symptomes?: { libelle: string; intensite: string }[];
  /** Ce qu'elle a dit elle-même pour aujourd'hui. */
  intimite?: { code: EnvieIntime; libelle: string };
}

/** Des repères généraux sur la phase : ils ne disent rien d'elle. */
export interface ReperesPhase {
  frequent: string;
  aDeux: string;
}

export type VuePartenaire =
  | { niveau: 'aucun'; partage: false; raison: RaisonSansPartage }
  | {
      niveau: 'discret';
      partage: true;
      /** Seul signal transmis : ces jours-ci méritent un peu plus d'attention. */
      jourAttentionne: boolean;
      lecture: string;
      rappel: string;
    }
  | {
      niveau: 'phases';
      partage: true;
      phase: CodePhase;
      libellePhase: string;
      lecture: string;
      attentions: readonly string[];
      reperes: ReperesPhase;
      details?: DetailsOuverts;
      rappel: string;
    }
  | {
      niveau: 'complet';
      partage: true;
      phase: CodePhase;
      libellePhase: string;
      lecture: string;
      attentions: readonly string[];
      reperes: ReperesPhase;
      details?: DetailsOuverts;
      /** Ce qu'elle a noté pour aujourd'hui. Absent si elle n'a rien noté. */
      ressenti?: { energie?: string; humeur?: string };
      rappel: string;
    };

/** Les deux seuls champs d'une journée que le partenaire puisse recevoir. */
function ressentiPartage(
  journee: JourneeCycle | undefined,
): { energie?: string; humeur?: string } | undefined {
  const energie = ENERGIES.find((e) => e.valeur === journee?.energie)?.libelle;
  const humeur = HUMEURS_CYCLE.find((h) => h.code === journee?.humeur)?.libelle;
  if (!energie && !humeur) return undefined;
  return { ...(energie ? { energie } : {}), ...(humeur ? { humeur } : {}) };
}

/**
 * Chaque bloc n'est calculé que si son ouverture est là, et ses champs sont
 * nommés un par un, pour la même raison que le ressenti.
 */
function detailsOuverts(
  etat: EtatCycle,
  journee: JourneeCycle | undefined,
  {
    ouvertures,
    symptomes,
    jour,
  }: {
    ouvertures: readonly OuvertureCycle[];
    symptomes: readonly Symptome[];
    jour: string;
  },
): DetailsOuverts | undefined {
  const details: DetailsOuverts = {};

  if (ouvertures.includes('dates')) {
    details.dates = {
      jourDuCycle: etat.jourDuCycle,
      dureeCycle: etat.estimations.dureeCycle,
      prochainesRegles: {
        debut: etat.prochainesReglesEntre.debut,
        fin: etat.prochainesReglesEntre.fin,
      },
      estimationDepassee: joursEntre(etat.prochainesReglesEntre.fin, jour) > 0,
      phases: phasesDatees(etat).map((p) => ({
        phase: p.phase,
        libelle: definitionPhase(p.phase).libelle,
        debut: p.debut,
        fin: p.fin,
        enCours: p.enCours,
      })),
    };
  }

  if (ouvertures.includes('fertilite')) {
    const actuelle = lectureFertilite(
      etat.debutDernieresRegles,
      etat.estimations,
      jour,
      etat.ovulationParTest ? etat.ovulationLe : undefined,
    );
    // Le repère d'un test ne vaut que pour le cycle où il a été fait.
    const fenetre =
      actuelle.position === 'apres'
        ? fenetreFertile(etat.prochainesReglesLe, {
            ...etat.estimations,
            ovulationAu: undefined,
          })
        : actuelle.fenetre;
    details.fertilite = {
      possibilite: possibiliteLe(jour, etat),
      position: actuelle.position,
      fenetre: { debut: fenetre.debut, fin: fenetre.fin },
      lecture: LECTURES_FERTILITE[actuelle.position],
      reserve: RESERVE_FERTILITE_PARTENAIRE,
    };
  }

  if (ouvertures.includes('symptomes')) {
    const duJour = symptomes
      .filter((s) => s.date === jour)
      .map((s) => ({
        libelle: definitionSymptome(s.type).libelle,
        intensite: INTENSITES.find((i) => i.valeur === s.intensite)?.libelle ?? '',
      }));
    if (duJour.length > 0) details.symptomes = duJour;
  }

  if (ouvertures.includes('intimite')) {
    const envie = ENVIES_INTIMES.find((e) => e.code === journee?.intimite);
    if (envie) details.intimite = { code: envie.code, libelle: envie.libelle };
  }

  return Object.keys(details).length > 0 ? details : undefined;
}

/** Des constats : aucune ne dit quoi faire, ni quand. */
const LECTURES_FERTILITE: Record<PositionFenetre, string> = {
  avant: 'La période la plus favorable à une grossesse approche.',
  dedans: 'C’est la période la plus favorable à une grossesse.',
  apres: 'La période la plus favorable de ce cycle est passée.',
};

const LECTURE_DISCRETE_ATTENTIONNEE =
  'Ces jours-ci méritent sans doute un peu plus d’attention que d’habitude.';
const LECTURE_DISCRETE_ORDINAIRE = 'Rien de particulier à signaler ces jours-ci.';

/** Phases sur lesquelles le niveau discret allume son unique signal. */
const PHASES_ATTENTIONNEES: readonly CodePhase[] = ['menstruelle', 'spm'];

export function vuePartenaire(
  etat: EtatCycle | undefined,
  niveau: NiveauCycle,
  /** Faux quand personne n’a encore été déclaré comme suivant son cycle. */
  declare = true,
  /** Journée notée **aujourd'hui**. Ignorée en dessous du niveau 3. */
  journee?: JourneeCycle,
  /** Ce qu'elle a ouvert en plus. Sans lui, rien de plus ne sort. */
  suite?: {
    ouvertures: readonly OuvertureCycle[];
    symptomes: readonly Symptome[];
    /** `YYYY-MM-DD`, le jour de la lecture. */
    jour: string;
  },
): VuePartenaire {
  if (!declare) return { niveau: 'aucun', partage: false, raison: 'non_declare' };
  if (niveau === 'aucun') {
    return { niveau: 'aucun', partage: false, raison: 'sans_partage' };
  }
  // Le niveau autorise quelque chose, mais il n’y a rien à projeter encore.
  if (!etat) return { niveau: 'aucun', partage: false, raison: 'sans_donnees' };

  if (niveau === 'discret') {
    const jourAttentionne = PHASES_ATTENTIONNEES.includes(etat.phase);
    return {
      niveau: 'discret',
      partage: true,
      jourAttentionne,
      lecture: jourAttentionne
        ? LECTURE_DISCRETE_ATTENTIONNEE
        : LECTURE_DISCRETE_ORDINAIRE,
      rappel: RAPPEL_AU_PARTENAIRE,
    };
  }

  const definition = definitionPhase(etat.phase);
  const details = suite && detailsOuverts(etat, journee, suite);
  const commun = {
    partage: true as const,
    phase: etat.phase,
    libellePhase: definition.libelle,
    lecture: definition.lecturePartenaire,
    attentions: definition.attentions,
    reperes: { frequent: definition.frequent, aDeux: definition.aDeux },
    ...(details ? { details } : {}),
    rappel: RAPPEL_AU_PARTENAIRE,
  };

  if (niveau === 'complet') {
    const ressenti = ressentiPartage(journee);
    return { niveau: 'complet', ...commun, ...(ressenti ? { ressenti } : {}) };
  }
  return { niveau: 'phases', ...commun };
}
