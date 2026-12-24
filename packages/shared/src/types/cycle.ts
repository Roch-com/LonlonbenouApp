/**
 * Pôle ④ — Cycle & fertilité : modèle de données et niveaux de partage.
 *
 * Règle non négociable : le niveau est **contrôlé exclusivement par la personne
 * concernée**. Ce n'est donc pas un consentement réciproque et cela ne passe
 * surtout pas par `basculerConsentement` — un partage mutuel se négocie à deux,
 * celui-ci ne se négocie pas du tout.
 *
 * Conséquence assumée sur les notifications : baisser son niveau **ne prévient
 * pas l'autre**. Annoncer « elle en partage moins » transformerait un droit en
 * dette. En revanche le niveau **courant** est toujours lisible par les deux :
 * personne ne doit croire qu'il voit tout alors qu'il ne voit qu'une partie.
 * On ne cache pas l'état, on ne commente pas les changements.
 */

import type { PartenaireId } from './couple';

export type NiveauCycle = 'aucun' | 'discret' | 'phases' | 'complet';

export interface DefinitionNiveauCycle {
  code: NiveauCycle;
  /** Rang au cahier des charges : 0 = ne rien partager. */
  rang: 0 | 1 | 2 | 3;
  libelle: string;
  /** Ce que l'autre voit, dit sans détour. */
  ceQueLautreVoit: string;
  /** `true` tant que le niveau n'est pas disponible. */
  aVenir?: boolean;
}

export const NIVEAUX_CYCLE: readonly DefinitionNiveauCycle[] = [
  {
    code: 'aucun',
    rang: 0,
    libelle: 'Rien du tout',
    ceQueLautreVoit: 'Rien. Le module reste entièrement privé.',
  },
  {
    code: 'discret',
    rang: 1,
    libelle: 'Discret',
    ceQueLautreVoit:
      'Une indication générale les jours plus sensibles, sans aucun détail ni date.',
  },
  {
    code: 'phases',
    rang: 2,
    libelle: 'Les phases',
    ceQueLautreVoit:
      'La phase en cours du cycle, sans les symptômes ni les notes personnelles.',
  },
  {
    code: 'complet',
    rang: 3,
    libelle: 'Les phases et le ressenti',
    ceQueLautreVoit:
      'La phase en cours, et l’énergie et l’humeur que vous notez pour le jour même. Le reste s’ouvre à part, juste en dessous.',
  },
] as const;

/**
 * Ce que la personne concernée peut ouvrir **en plus** du niveau, une chose à
 * la fois. Tout est fermé au départ.
 *
 * Des ouvertures séparées plutôt qu'un niveau 4 : quelqu'un peut vouloir
 * partager ses jours fertiles sans dire ses douleurs, ou l'inverse. Les ranger
 * sur une échelle obligerait à tout donner pour en donner un peu.
 */
export type OuvertureCycle = 'dates' | 'fertilite' | 'symptomes' | 'intimite';

export const OUVERTURES_CYCLE: readonly {
  code: OuvertureCycle;
  libelle: string;
  /** Dit aussi ce qui s'en déduit : c'est ici que le consentement se donne. */
  ceQueLautreVoit: string;
}[] = [
  {
    code: 'dates',
    libelle: 'Mes dates',
    ceQueLautreVoit:
      'Le jour du cycle, les phases et les prochaines règles. Un retard se verra.',
  },
  {
    code: 'fertilite',
    libelle: 'Ma fertilité',
    ceQueLautreVoit:
      'Les périodes favorables ou non à une grossesse. Vos dates s’en déduisent.',
  },
  {
    code: 'symptomes',
    libelle: 'Ce que je ressens',
    ceQueLautreVoit: 'Les symptômes notés pour le jour même. Jamais vos notes.',
  },
  {
    code: 'intimite',
    libelle: 'Mon envie du jour',
    ceQueLautreVoit:
      'Ce que vous notez pour aujourd’hui sur l’intimité. Rien si vous ne notez rien.',
  },
] as const;

/** Les niveaux où l'autre voit déjà la phase : en dessous, rien ne s'ouvre. */
export function ouverturesPossibles(niveau: NiveauCycle): boolean {
  return niveau === 'phases' || niveau === 'complet';
}

export function definitionNiveauCycle(code: NiveauCycle): DefinitionNiveauCycle {
  const trouve = NIVEAUX_CYCLE.find((n) => n.code === code);
  if (!trouve) throw new Error(`Niveau de cycle inconnu : ${code}`);
  return trouve;
}

/** Niveaux proposables aujourd'hui. */
export function niveauxDisponibles(): DefinitionNiveauCycle[] {
  return NIVEAUX_CYCLE.filter((n) => !n.aVenir);
}

// ------------------------------------------------------------ saisie manuelle

export interface Regles {
  id: string;
  /** `YYYY-MM-DD`. */
  debutLe: string;
  finLe?: string;
  saisiLe: string;
}

export type TypeSymptome =
  | 'crampes'
  | 'fatigue'
  | 'maux_de_tete'
  | 'sensibilite'
  | 'ballonnements'
  | 'sommeil_difficile'
  | 'energie'
  | 'envies';

export interface DefinitionSymptome {
  code: TypeSymptome;
  libelle: string;
  emoji: string;
}

/**
 * Vocabulaire de la personne concernée, pour elle-même. Ces libellés ne sont
 * **jamais** montrés au partenaire, à aucun niveau. Le niveau 3 partage un
 * ressenti choisi pour cela (`JourneeCycle`), pas les symptômes.
 */
export const SYMPTOMES: readonly DefinitionSymptome[] = [
  { code: 'crampes', libelle: 'Crampes', emoji: '🌊' },
  { code: 'fatigue', libelle: 'Fatigue', emoji: '🌙' },
  { code: 'maux_de_tete', libelle: 'Maux de tête', emoji: '💫' },
  { code: 'sensibilite', libelle: 'Sensibilité', emoji: '🌸' },
  { code: 'ballonnements', libelle: 'Ballonnements', emoji: '🫧' },
  { code: 'sommeil_difficile', libelle: 'Sommeil difficile', emoji: '🌘' },
  { code: 'energie', libelle: 'Beaucoup d’énergie', emoji: '✨' },
  { code: 'envies', libelle: 'Envies', emoji: '🍫' },
] as const;

export function definitionSymptome(code: TypeSymptome): DefinitionSymptome {
  const trouve = SYMPTOMES.find((s) => s.code === code);
  if (!trouve) throw new Error(`Symptôme inconnu : ${code}`);
  return trouve;
}

export type Intensite = 1 | 2 | 3;

export const INTENSITES: readonly { valeur: Intensite; libelle: string }[] = [
  { valeur: 1, libelle: 'Léger' },
  { valeur: 2, libelle: 'Moyen' },
  { valeur: 3, libelle: 'Fort' },
] as const;

export interface Symptome {
  id: string;
  /** `YYYY-MM-DD`. */
  date: string;
  type: TypeSymptome;
  intensite: Intensite;
  note?: string;
}

/** Au-delà, ce n'est plus une note mais un journal ; la base la borne aussi. */
export const LONGUEUR_NOTE_SYMPTOME = 500;

// ------------------------------------------------------------- journée notée

/** 1 = basse, 3 = haute. */
export type NiveauEnergie = 1 | 2 | 3;

export const ENERGIES: readonly { valeur: NiveauEnergie; libelle: string }[] = [
  { valeur: 1, libelle: 'Basse' },
  { valeur: 2, libelle: 'Moyenne' },
  { valeur: 3, libelle: 'Haute' },
] as const;

export type HumeurCycle = 'sereine' | 'joyeuse' | 'sensible' | 'tendue' | 'lasse';

export const HUMEURS_CYCLE: readonly { code: HumeurCycle; libelle: string }[] = [
  { code: 'sereine', libelle: 'Sereine' },
  { code: 'joyeuse', libelle: 'Joyeuse' },
  { code: 'sensible', libelle: 'Sensible' },
  { code: 'tendue', libelle: 'Tendue' },
  { code: 'lasse', libelle: 'Lasse' },
] as const;

export type FluxCycle = 1 | 2 | 3;

export const FLUX: readonly { valeur: FluxCycle; libelle: string }[] = [
  { valeur: 1, libelle: 'Léger' },
  { valeur: 2, libelle: 'Moyen' },
  { valeur: 3, libelle: 'Abondant' },
] as const;

export type TestOvulation = 'negatif' | 'positif';

/**
 * L'envie d'intimité du jour, **dite par la personne et jamais calculée**.
 *
 * Aucune phase ne la devine et rien ne s'affiche en son absence : une app qui
 * annoncerait « c'est un bon jour » parlerait de consentement à sa place.
 */
export type EnvieIntime = 'envie' | 'tendresse' | 'repos';

export const ENVIES_INTIMES: readonly { code: EnvieIntime; libelle: string }[] = [
  { code: 'envie', libelle: 'Envie d’intimité' },
  { code: 'tendresse', libelle: 'Plutôt de la tendresse' },
  { code: 'repos', libelle: 'Pas aujourd’hui' },
] as const;

/**
 * Ce que la personne note d'une journée. Un seul enregistrement par jour.
 *
 * `energie` et `humeur` sont les **deux seuls champs** que le niveau 3 peut
 * montrer, et seulement ceux du jour même. `intimite` a sa propre ouverture.
 * `flux` et `testOvulation` ne sortent jamais.
 */
export interface JourneeCycle {
  /** `YYYY-MM-DD`. */
  date: string;
  energie?: NiveauEnergie;
  humeur?: HumeurCycle;
  flux?: FluxCycle;
  testOvulation?: TestOvulation;
  intimite?: EnvieIntime;
}

/** Une journée dont tout a été retiré n'a plus lieu d'être conservée. */
export function journeeVide(journee: JourneeCycle): boolean {
  return (
    journee.energie === undefined &&
    journee.humeur === undefined &&
    journee.flux === undefined &&
    journee.testOvulation === undefined &&
    journee.intimite === undefined
  );
}

// -------------------------------------------------------------------- phases

export type CodePhase =
  'menstruelle' | 'folliculaire' | 'ovulatoire' | 'luteale' | 'spm';

export interface DefinitionPhase {
  code: CodePhase;
  /** Pour la personne concernée : son propre vocabulaire, sans détour. */
  libelle: string;
  /**
   * Pour le partenaire. Deux règles tenues par les tests :
   *   - **parle des jours, jamais de la personne** — d'où l'absence du mot
   *     « elle » : aucune phrase ne prétend dire comment elle va ;
   *   - **aucun vocabulaire clinique**, aucune interprétation de son
   *     comportement. « C'est tes hormones » est exactement ce que cette app ne
   *     doit jamais permettre de dire.
   */
  lecturePartenaire: string;
  /** Gestes concrets proposés au partenaire. Des actions, pas des explications. */
  attentions: readonly string[];
  /** Ce qui est fréquent, en général. Jamais ce qu'une personne ressent. */
  frequent: string;
  /** Se retrouver à deux ces jours-là. Un repère, jamais une promesse d'envie. */
  aDeux: string;
}

export const PHASES: readonly DefinitionPhase[] = [
  {
    code: 'menstruelle',
    libelle: 'Règles',
    lecturePartenaire: 'Ces jours-ci demandent souvent un peu plus de douceur.',
    attentions: [
      'Proposer quelque chose de calme, sans en faire un événement.',
      'Prendre une corvée sans qu’on ait eu à la demander.',
    ],
    frequent:
      'Moins d’énergie, un ventre sensible, un besoin de calme : fréquents, pas systématiques.',
    aDeux:
      'L’intimité reste possible si vous en avez envie tous les deux. La chaleur et les bras font souvent du bien.',
  },
  {
    code: 'folliculaire',
    libelle: 'Phase folliculaire',
    lecturePartenaire: 'Une période où l’élan revient souvent.',
    attentions: [
      'Bon moment pour proposer une sortie ou relancer un projet à deux.',
    ],
    frequent: 'L’énergie et la bonne humeur reviennent souvent, jour après jour.',
    aDeux: 'Souvent une bonne période pour sortir et se retrouver.',
  },
  {
    code: 'ovulatoire',
    libelle: 'Ovulation',
    lecturePartenaire: 'Une période souvent plus lumineuse.',
    attentions: ['Prévoir quelque chose ensemble, si l’envie est partagée.'],
    frequent:
      'Beaucoup décrivent plus d’entrain et de désir. Ce n’est pas une règle.',
    aDeux:
      'C’est la période où une grossesse est la plus probable : parlez-en, projet ou non.',
  },
  {
    code: 'luteale',
    libelle: 'Phase lutéale',
    lecturePartenaire: 'Le rythme redescend doucement sur ces jours-là.',
    attentions: ['Rien de particulier à faire, juste rester disponible.'],
    frequent: 'L’énergie baisse souvent peu à peu, et le sommeil compte davantage.',
    aDeux: 'Une soirée tranquille vaut souvent mieux qu’un programme chargé.',
  },
  {
    code: 'spm',
    libelle: 'Avant les règles',
    lecturePartenaire: 'La fin de cycle peut être plus rude à traverser.',
    attentions: [
      'Alléger ce qui peut l’être dans la semaine.',
      'Demander comment ça va, simplement, sans chercher de cause.',
    ],
    frequent:
      'Sommeil léger, tensions, émotions plus vives : fréquents, et bien réels.',
    aDeux: 'Écouter avant de proposer des solutions. Laisser l’envie venir.',
  },
] as const;

export function definitionPhase(code: CodePhase): DefinitionPhase {
  const trouve = PHASES.find((p) => p.code === code);
  if (!trouve) throw new Error(`Phase inconnue : ${code}`);
  return trouve;
}

/**
 * Affiché en permanence au partenaire, au-dessus de tout le reste.
 * C'est la phrase la plus importante du module.
 */
export const RAPPEL_AU_PARTENAIRE =
  'Ceci ne dit pas comment elle va : demandez-lui. ' +
  'N’attribuez jamais ce qu’elle ressent à son cycle.';

/**
 * Affiché en permanence à la personne concernée.
 * Le module prévoit ; il ne diagnostique pas et ne protège de rien.
 */
export const AVERTISSEMENT_MEDICAL =
  'Des estimations : ni un avis médical, ni un moyen de contraception, ' +
  'ni une méthode fiable pour éviter ou obtenir une grossesse.';

export interface PartageCycle {
  /** La personne concernée, seule à pouvoir écrire ce réglage. */
  porteuseId: PartenaireId;
  niveau: NiveauCycle;
  /**
   * Durée de cycle annoncée par la personne concernée, en jours.
   *
   * Elle prime sur la moyenne calculée. Quelqu'un qui sait son cycle de
   * 30 jours n'a pas à attendre que l'app le déduise, et l'app n'a pas à le
   * contredire : au début il n'y a qu'une seule date saisie, donc aucun
   * intervalle observable, et tout était calculé sur 28 jours par défaut.
   *
   * Absente = on s'en remet aux cycles observés, comme avant.
   */
  dureeDeclaree?: number;
  /**
   * Mode « désir d'enfant » (§8.13) : met en avant la fenêtre de fertilité.
   *
   * Réglage de la personne concernée, comme le niveau. Il ne change rien à ce
   * que le partenaire voit : la projection reste celle que le niveau autorise.
   */
  desirEnfant?: boolean;
  /**
   * Rappels privés. Éteints par défaut : ils s'adressent à la seule personne
   * concernée, et leur texte ne nomme jamais le cycle.
   */
  rappels?: boolean;
  /** Ce qu'elle ouvre en plus du niveau. Absent ou vide = rien. */
  ouvertures?: readonly OuvertureCycle[];
  majLe: string;
}

/**
 * Seule la personne concernée peut saisir des données ou changer le niveau.
 * Cette fonction est le point de contrôle unique — toute écriture passe par là.
 */
export function estLaPorteuse(
  partage: PartageCycle | undefined,
  auteurId: PartenaireId | undefined,
): boolean {
  return (
    partage !== undefined &&
    auteurId !== undefined &&
    partage.porteuseId === auteurId
  );
}

/**
 * Change le niveau. Lève si quelqu'un d'autre que la personne concernée
 * l'essaie : la règle est dans le code, pas seulement dans l'interface.
 */
export function definirNiveauCycle(
  partage: PartageCycle,
  auteurId: PartenaireId,
  niveau: NiveauCycle,
  maintenant: string = new Date().toISOString(),
): PartageCycle {
  if (auteurId !== partage.porteuseId) {
    throw new Error(
      'Seule la personne concernée peut changer le niveau de partage du cycle',
    );
  }
  return {
    ...partage,
    niveau,
    // Redescendre referme tout : remonter plus tard ne doit pas rouvrir en
    // silence ce qu'elle avait cessé de partager.
    ouvertures: ouverturesPossibles(niveau) ? partage.ouvertures : [],
    majLe: maintenant,
  };
}

/** Ouvre ou ferme une chose. Même garde que le niveau. */
export function basculerOuvertureCycle(
  partage: PartageCycle,
  auteurId: PartenaireId,
  ouverture: OuvertureCycle,
  actif: boolean,
  maintenant: string = new Date().toISOString(),
): PartageCycle {
  if (auteurId !== partage.porteuseId) {
    throw new Error(
      'Seule la personne concernée peut changer ce qu’elle ouvre de son cycle',
    );
  }
  if (actif && !ouverturesPossibles(partage.niveau)) {
    throw new Error('Le niveau de partage ne permet aucune ouverture');
  }
  const autres = (partage.ouvertures ?? []).filter((o) => o !== ouverture);
  return {
    ...partage,
    ouvertures: actif ? [...autres, ouverture] : autres,
    majLe: maintenant,
  };
}
