/**
 * Pôle ③ — Vie pratique partagée, côté serveur.
 *
 * Le rejeu est plus direct que les tranches précédentes, et c'est normal : ces
 * données sont `couple` **par construction**. Un agenda commun, des projets
 * communs, des sorties communes — il n'y a pas de consentement mutuel à
 * vérifier, pas de miroir à faire jouer, pas de niveau de partage.
 *
 * Reste donc le seul contrôle qui compte ici : **appartenance au couple, et
 * couple non dissocié**. Les fonctions de lecture du partagé (`trierProjets`,
 * `journal`, `evenementsAVenir`) restent côté client : elles n'ont rien à
 * cacher, seulement à ordonner.
 *
 * Deux règles héritées du modèle et conservées telles quelles :
 *   - `visibilite` vaut toujours `couple`, posé par le serveur, jamais reçu du
 *     client. Le projet surprise (P1) sera la seule exception ;
 *   - **rien n'est jamais agrégé par personne.** `faitPar` est conservé pour
 *     afficher qui a coché *un* jalon donné ; aucun décompte ne s'en déduit.
 */

import { randomUUID } from 'node:crypto';
import {
  basculerJalon,
  CATEGORIES_EVENEMENT,
  CATEGORIES_PROJET,
  CATEGORIES_SORTIE,
  deplacerJalon,
  deprogrammer,
  encoreSecret,
  estJourCivil,
  jalonFait,
  marquerVecue,
  prochainRappelAgenda,
  programmer,
  REPETITIONS,
  datesRetireesApres,
  sansLaDate,
  rouvrir,
  type CategorieEvenement,
  type CategorieProjet,
  type CategorieSortie,
  type Evenement,
  type Initiative,
  type Jalon,
  type PartenaireId,
  type Projet,
  type Repetition,
} from '@lonlonbenu/shared';
import { projetsVisiblesPar } from '@lonlonbenu/shared';
import type { CoupleServeur, Depot } from '../../domaine/depot.ts';

export type RefusViePratique =
  | 'couple_introuvable'
  | 'non_membre'
  | 'couple_dissocie'
  | 'donnees_invalides'
  | 'introuvable'
  /** L'autre a changé l'état entre-temps : la sortie est déjà vécue, par exemple. */
  | 'etat_incompatible';

export interface VueViePratique {
  evenements: Evenement[];
  projets: Projet[];
  initiatives: Initiative[];
}

type Resultat<T = undefined> = {
  ok: boolean;
  motif?: RefusViePratique;
  valeur?: T;
  /**
   * Le changement porte sur une surprise encore cachée : l'autre téléphone ne
   * doit pas être prévenu, même sans dire de quoi il s'agit.
   */
  discret?: boolean;
};

export interface BrouillonEvenement {
  titre: string;
  categorie: CategorieEvenement;
  debut: string;
  fin?: string;
  journeeEntiere: boolean;
  lieu?: string;
  note?: string;
  rappelHeures?: number;
  repetition?: Repetition;
}

/** Absent : inchangé. `null` : effacé. */
export interface ModificationsProjet {
  titre?: string;
  categorie?: CategorieProjet | null;
  intention?: string | null;
  echeance?: string | null;
  /** `null`, ou un jour déjà venu : la surprise est dévoilée. */
  revelerLe?: string | null;
}

export interface ModificationsJalon {
  titre?: string;
  echeance?: string | null;
  /** `null` : le jalon revient aux deux. */
  assigneA?: PartenaireId | null;
}

export interface ModificationsInitiative {
  titre?: string;
  categorie?: CategorieSortie;
  /** Seulement une fois vécue. */
  souvenir?: string | null;
  /** `YYYY-MM-DD`. */
  vecueLe?: string;
}

export interface ServiceViePratique {
  lire(
    coupleId: string,
    lecteurId: PartenaireId,
  ): Promise<Resultat<VueViePratique>>;

  ajouterEvenement(
    coupleId: string,
    moiId: PartenaireId,
    brouillon: BrouillonEvenement,
  ): Promise<Resultat<Evenement>>;
  /** Remplace tous les champs. Vaut pour toute la série si l'événement revient. */
  modifierEvenement(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
    brouillon: BrouillonEvenement,
  ): Promise<Resultat<Evenement>>;
  /**
   * Corrige une seule date d'une série : elle en sort et devient un événement
   * à part. `introuvable` si la série n'y passe pas, ou plus.
   */
  modifierUneDate(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
    jour: string,
    brouillon: BrouillonEvenement,
  ): Promise<Resultat<Evenement>>;
  /** Retire une seule date. Les autres restent. */
  supprimerUneDate(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
    jour: string,
  ): Promise<Resultat<void>>;
  supprimerEvenement(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
  ): Promise<Resultat>;

  creerProjet(
    coupleId: string,
    moiId: PartenaireId,
    titre: string,
    intention?: string,
    /**
     * Projet surprise (§8.10) : `YYYY-MM-DD` à partir duquel il devient
     * commun. Avant cette date, seul son auteur le voit.
     */
    revelerLe?: string,
    categorie?: CategorieProjet,
    echeance?: string,
  ): Promise<Resultat<Projet>>;
  modifierProjet(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    modifications: ModificationsProjet,
  ): Promise<Resultat<Projet>>;
  /** Emporte ses jalons et son enveloppe. Les souvenirs qui le citent restent. */
  supprimerProjet(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
  ): Promise<Resultat>;
  ajouterJalon(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    titre: string,
    echeance?: string,
    /** Absent : le jalon revient aux deux (§8.10). */
    assigneA?: PartenaireId,
  ): Promise<Resultat<Projet>>;
  cocherJalon(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    jalonId: string,
    /**
     * L'état voulu. Absent, on bascule : deux personnes qui cochent la même
     * étape au même moment la décocheraient.
     */
    fait?: boolean,
  ): Promise<Resultat<Projet>>;
  modifierJalon(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    jalonId: string,
    modifications: ModificationsJalon,
  ): Promise<Resultat<Projet>>;
  deplacerJalon(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    jalonId: string,
    sens: 'haut' | 'bas',
  ): Promise<Resultat<Projet>>;
  supprimerJalon(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    jalonId: string,
  ): Promise<Resultat<Projet>>;
  archiverProjet(
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    archive: boolean,
  ): Promise<Resultat<Projet>>;

  proposerInitiative(
    coupleId: string,
    moiId: PartenaireId,
    titre: string,
    categorie: CategorieSortie,
  ): Promise<Resultat<Initiative>>;
  programmerInitiative(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
    prevuePour: string,
  ): Promise<Resultat<Initiative>>;
  vivreInitiative(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
    souvenir?: string,
  ): Promise<Resultat<Initiative>>;
  modifierInitiative(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
    modifications: ModificationsInitiative,
  ): Promise<Resultat<Initiative>>;
  /** Retire la date : la sortie redevient une envie. */
  deprogrammerInitiative(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
  ): Promise<Resultat<Initiative>>;
  /** Notée vécue par erreur. */
  rouvrirInitiative(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
  ): Promise<Resultat<Initiative>>;
  supprimerInitiative(
    coupleId: string,
    moiId: PartenaireId,
    id: string,
  ): Promise<Resultat>;
}

const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Un début d'événement doit être relisible — sinon il ferme les écrans.
 *
 * Le client envoyait `2026-08-30T00009:00` quand l'heure saisie n'était pas
 * au format attendu, et le serveur l'acceptait : seule sa présence était
 * vérifiée. La donnée restait ensuite dans la base et rejouait le défaut à
 * chaque lecture. Un client corrigé ne suffit pas : les deux téléphones ne se
 * mettent pas à jour au même instant, et rien n'oblige un client à être à jour.
 */
function debutValide(debut: string, journeeEntiere: boolean): boolean {
  if (journeeEntiere) return estJourCivil(debut);
  return estJourCivil(debut.slice(0, 10)) && !Number.isNaN(Date.parse(debut));
}

/** Un mois : au-delà, un rappel ne rappelle plus rien. */
const RAPPEL_MAX_HEURES = 31 * 24;

const texte = (valeur: unknown): string =>
  typeof valeur === 'string' ? valeur.trim() : '';

/**
 * Les champs d'un événement, nettoyés, ou `undefined` si l'un d'eux ne tient
 * pas. La même lecture sert à créer et à corriger.
 *
 * Une catégorie inconnue est refusée : l'écran qui la dessine lève.
 */
function champsEvenement(
  b: BrouillonEvenement,
): Omit<Evenement, 'id' | 'creePar' | 'creeLe' | 'visibilite'> | undefined {
  const titre = texte(b.titre);
  if (!titre || typeof b.debut !== 'string') return undefined;
  if (!debutValide(b.debut, b.journeeEntiere)) return undefined;
  if (!CATEGORIES_EVENEMENT.some((c) => c.code === b.categorie)) return undefined;
  if (b.repetition && !REPETITIONS.some((r) => r.code === b.repetition)) {
    return undefined;
  }
  if (
    b.rappelHeures !== undefined &&
    (!Number.isInteger(b.rappelHeures) ||
      b.rappelHeures < 0 ||
      b.rappelHeures > RAPPEL_MAX_HEURES)
  ) {
    return undefined;
  }
  if (b.fin !== undefined) {
    if (typeof b.fin !== 'string' || !debutValide(b.fin, b.journeeEntiere)) {
      return undefined;
    }
    // Finir avant d'avoir commencé le rangerait aussitôt dans le passé.
    if (Date.parse(b.fin) < Date.parse(b.debut)) return undefined;
  }

  return {
    titre,
    categorie: b.categorie,
    debut: b.debut,
    fin: b.fin,
    journeeEntiere: b.journeeEntiere,
    lieu: texte(b.lieu) || undefined,
    note: texte(b.note) || undefined,
    rappelHeures: b.rappelHeures,
    repetition: b.repetition || undefined,
  };
}

async function autoriser(
  depot: Depot,
  coupleId: string,
  lecteurId: PartenaireId,
): Promise<{ couple: CoupleServeur } | { motif: RefusViePratique }> {
  const enregistrement = await depot.couples.parId(coupleId);
  if (!enregistrement) return { motif: 'couple_introuvable' };
  if (enregistrement.dissocieLe) return { motif: 'couple_dissocie' };
  if (!enregistrement.couple.partenaires.some((p) => p.id === lecteurId)) {
    return { motif: 'non_membre' };
  }
  return { couple: enregistrement };
}

/**
 * Répare à la lecture les événements dont l'heure est illisible.
 *
 * Avant que la saisie ne soit validée, le client pouvait enregistrer
 * `2026-08-30T00009:00` : le jour est intact, seule l'heure est perdue. Les
 * clients déjà installés appellent `new Date(debut).toISOString()` dessus, ce
 * qui lève et ferme l'application — y compris l'écran d'où l'on pourrait
 * supprimer l'événement fautif. Ils ne peuvent pas se corriger eux-mêmes.
 *
 * On les rend donc en « toute la journée » : ce chemin-là ne parse rien et ne
 * lève nulle part. C'est aussi tout ce qu'on sait honnêtement — deviner
 * l'heure voulue serait inventer une donnée que personne n'a saisie.
 *
 * La réparation est faite à la lecture et non en base : elle vaut pour toutes
 * les lignes déjà écrites, sans migration, et devient inerte dès qu'il n'y a
 * plus rien à réparer.
 */
function reparerHorodatage(evenement: Evenement): Evenement {
  if (evenement.journeeEntiere) return evenement;
  if (!Number.isNaN(Date.parse(evenement.debut))) return evenement;

  const jour = evenement.debut.slice(0, 10);
  if (!FORMAT_JOUR.test(jour)) return evenement;

  return { ...evenement, debut: jour, fin: undefined, journeeEntiere: true };
}

export function creerServiceViePratique(
  depot: Depot,
  /**
   * Fait repasser le serveur à l'heure d'un rappel. Un événement ajouté,
   * déplacé ou rappelé plus tôt doit avancer ce passage.
   */
  armer: (quand: Date) => void = () => undefined,
): ServiceViePratique {
  const armerLeRappel = (evenement: Evenement) => {
    const quand = prochainRappelAgenda([evenement]);
    if (quand) armer(quand);
  };

  /** Enchaîne le contrôle d'accès et l'opération, pour ne pas l'oublier. */
  async function avecAcces<T>(
    coupleId: string,
    moiId: PartenaireId,
    operation: () => Promise<Resultat<T>>,
  ): Promise<Resultat<T>> {
    const acces = await autoriser(depot, coupleId, moiId);
    if ('motif' in acces) return { ok: false, motif: acces.motif };
    return operation();
  }

  /**
   * Toute écriture sur un projet passe par ici.
   *
   * Une surprise que la personne ne voit pas se comporte **exactement** comme
   * un projet qui n'existe pas : même motif, même code. Le changement n'est
   * appelé, et ne peut donc refuser autrement, que si elle la voit.
   */
  const surProjet = (
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    changement: (projet: Projet) => Projet | RefusViePratique,
  ): Promise<Resultat<Projet>> =>
    avecAcces(coupleId, moiId, async () => {
      let motif: RefusViePratique = 'introuvable';
      const change = await depot.viePratique.changerProjet(
        coupleId,
        projetId,
        (projet) => {
          if (projetsVisiblesPar([projet], moiId).length === 0) return undefined;
          const issue = changement(projet);
          if (typeof issue !== 'string') return issue;
          motif = issue;
          return undefined;
        },
      );
      return change
        ? { ok: true, valeur: change, discret: encoreSecret(change) }
        : { ok: false, motif };
    });

  /** Comme `surProjet`, sur une étape précise. */
  const surJalon = (
    coupleId: string,
    moiId: PartenaireId,
    projetId: string,
    jalonId: string,
    changement: (projet: Projet) => Projet,
  ) =>
    surProjet(coupleId, moiId, projetId, (projet) =>
      projet.jalons.some((j) => j.id === jalonId)
        ? changement(projet)
        : 'introuvable',
    );

  const surInitiative = (
    coupleId: string,
    moiId: PartenaireId,
    id: string,
    changement: (initiative: Initiative) => Initiative | RefusViePratique,
  ): Promise<Resultat<Initiative>> =>
    avecAcces(coupleId, moiId, async () => {
      let motif: RefusViePratique = 'introuvable';
      const change = await depot.viePratique.changerInitiative(
        coupleId,
        id,
        (initiative) => {
          const issue = changement(initiative);
          if (typeof issue !== 'string') return issue;
          motif = issue;
          return undefined;
        },
      );
      return change ? { ok: true, valeur: change } : { ok: false, motif };
    });

  /**
   * On n'assigne qu'à quelqu'un du couple : un identifiant étranger afficherait
   * une étape attribuée à personne.
   */
  const estDuCouple = async (coupleId: string, id: PartenaireId) =>
    !!(await depot.couples.parId(coupleId))?.couple.partenaires.some(
      (p) => p.id === id,
    );

  return {
    lire: (coupleId, lecteurId) =>
      avecAcces(coupleId, lecteurId, async () => ({
        ok: true,
        valeur: {
          evenements: (await depot.viePratique.evenements(coupleId)).map(
            reparerHorodatage,
          ),
          // Filtrage des projets surprise : un projet encore secret ne
          // franchit pas la frontière du serveur. C'est la seule asymétrie
          // assumée de l'application — ce qui est caché n'est pas une
          // observation de l'autre, c'est un cadeau qu'on lui prépare.
          projets: projetsVisiblesPar(
            await depot.viePratique.projets(coupleId),
            lecteurId,
          ),
          initiatives: await depot.viePratique.initiatives(coupleId),
        },
      })),

    ajouterEvenement: (coupleId, moiId, brouillon) =>
      avecAcces(coupleId, moiId, async () => {
        const champs = champsEvenement(brouillon);
        if (!champs) return { ok: false, motif: 'donnees_invalides' };

        const evenement: Evenement = {
          ...champs,
          id: randomUUID(),
          creePar: moiId,
          creeLe: new Date().toISOString(),
          // Posé par le serveur, jamais reçu du client.
          visibilite: 'couple',
        };
        await depot.viePratique.enregistrerEvenement(coupleId, evenement);
        armerLeRappel(evenement);
        return { ok: true, valeur: evenement };
      }),

    modifierEvenement: (coupleId, moiId, id, brouillon) =>
      avecAcces(coupleId, moiId, async () => {
        const champs = champsEvenement(brouillon);
        if (!champs) return { ok: false, motif: 'donnees_invalides' };

        const evenement = await depot.viePratique.changerEvenement(
          coupleId,
          id,
          ({ datesRetirees, ...actuel }) => {
            const change = { ...actuel, ...champs };
            const gardees = datesRetireesApres(change, datesRetirees);
            return gardees ? { ...change, datesRetirees: gardees } : change;
          },
        );
        if (!evenement) return { ok: false, motif: 'introuvable' };
        armerLeRappel(evenement);
        return { ok: true, valeur: evenement };
      }),

    modifierUneDate: (coupleId, moiId, id, jour, brouillon) =>
      avecAcces(coupleId, moiId, async () => {
        const champs = champsEvenement({ ...brouillon, repetition: undefined });
        if (!champs || !FORMAT_JOUR.test(jour)) {
          return { ok: false, motif: 'donnees_invalides' };
        }

        const detache: Evenement = {
          ...champs,
          id: randomUUID(),
          creePar: moiId,
          creeLe: new Date().toISOString(),
          visibilite: 'couple',
        };
        const serie = await depot.viePratique.changerEvenement(
          coupleId,
          id,
          (actuel) => sansLaDate(actuel, jour),
          detache,
        );
        if (!serie) return { ok: false, motif: 'introuvable' };
        armerLeRappel(detache);
        armerLeRappel(serie);
        return { ok: true, valeur: detache };
      }),

    supprimerUneDate: (coupleId, moiId, id, jour) =>
      avecAcces(coupleId, moiId, async () => {
        const serie = await depot.viePratique.changerEvenement(
          coupleId,
          id,
          (actuel) => sansLaDate(actuel, jour),
        );
        if (!serie) return { ok: false, motif: 'introuvable' };
        armerLeRappel(serie);
        return { ok: true };
      }),

    supprimerEvenement: (coupleId, moiId, id) =>
      avecAcces(coupleId, moiId, async () => {
        const existait = await depot.viePratique.supprimerEvenement(coupleId, id);
        return existait ? { ok: true } : { ok: false, motif: 'introuvable' };
      }),

    creerProjet: (
      coupleId,
      moiId,
      titre,
      intention,
      revelerLe,
      categorie,
      echeance,
    ) =>
      avecAcces(coupleId, moiId, async () => {
        const propre = titre.trim();
        if (!propre) return { ok: false, motif: 'donnees_invalides' };
        if (
          categorie !== undefined &&
          !CATEGORIES_PROJET.some((c) => c.code === categorie)
        ) {
          return { ok: false, motif: 'donnees_invalides' };
        }

        // Une date de révélation mal formée ferait un projet secret pour
        // toujours — exactement ce que le module ne promet pas.
        if (revelerLe !== undefined && !estJourCivil(revelerLe)) {
          return { ok: false, motif: 'donnees_invalides' };
        }
        if (echeance !== undefined && !estJourCivil(echeance)) {
          return { ok: false, motif: 'donnees_invalides' };
        }

        const projet: Projet = {
          id: randomUUID(),
          titre: propre,
          intention: intention?.trim() || undefined,
          jalons: [],
          creePar: moiId,
          creeLe: new Date().toISOString(),
          revelerLe,
          ...(categorie ? { categorie } : {}),
          ...(echeance ? { echeance } : {}),
        };
        await depot.viePratique.enregistrerProjet(coupleId, projet);
        return { ok: true, valeur: projet, discret: encoreSecret(projet) };
      }),

    async modifierProjet(coupleId, moiId, projetId, m) {
      const invalide =
        (m.titre !== undefined && !texte(m.titre)) ||
        (m.categorie != null &&
          !CATEGORIES_PROJET.some((c) => c.code === m.categorie)) ||
        (m.echeance != null && !estJourCivil(m.echeance)) ||
        (m.revelerLe != null && !estJourCivil(m.revelerLe));

      return surProjet(coupleId, moiId, projetId, (projet) => {
        if (invalide) return 'donnees_invalides';

        const revelerLe =
          m.revelerLe === undefined ? projet.revelerLe : (m.revelerLe ?? undefined);
        // Ce qui est commun le reste : cacher après coup un projet que l'autre
        // connaît ne serait plus une surprise, mais une dissimulation.
        if (
          revelerLe !== projet.revelerLe &&
          !encoreSecret(projet) &&
          encoreSecret({ revelerLe })
        ) {
          return 'donnees_invalides';
        }

        return {
          ...projet,
          ...(m.titre !== undefined ? { titre: texte(m.titre) } : {}),
          ...(m.intention !== undefined
            ? { intention: texte(m.intention) || undefined }
            : {}),
          ...(m.categorie !== undefined
            ? { categorie: m.categorie ?? undefined }
            : {}),
          ...(m.echeance !== undefined
            ? { echeance: m.echeance ?? undefined }
            : {}),
          revelerLe,
        };
      });
    },

    supprimerProjet: (coupleId, moiId, projetId) =>
      avecAcces(coupleId, moiId, async () => {
        const projet = await depot.viePratique.projetParId(coupleId, projetId);
        if (!projet || projetsVisiblesPar([projet], moiId).length === 0) {
          return { ok: false, motif: 'introuvable' };
        }
        const existait = await depot.viePratique.supprimerProjet(
          coupleId,
          projetId,
        );
        return existait
          ? { ok: true, discret: encoreSecret(projet) }
          : { ok: false, motif: 'introuvable' };
      }),

    ajouterJalon: (coupleId, moiId, projetId, titre, echeance, assigneA) =>
      avecAcces(coupleId, moiId, async () => {
        const propre = titre.trim();
        if (!propre) return { ok: false, motif: 'donnees_invalides' };
        if (echeance !== undefined && !estJourCivil(echeance)) {
          return { ok: false, motif: 'donnees_invalides' };
        }
        if (assigneA !== undefined && !(await estDuCouple(coupleId, assigneA))) {
          return { ok: false, motif: 'donnees_invalides' };
        }

        const jalon: Jalon = {
          id: randomUUID(),
          titre: propre,
          echeance,
          ...(assigneA ? { assigneA } : {}),
        };
        return surProjet(coupleId, moiId, projetId, (projet) => ({
          ...projet,
          jalons: [...projet.jalons, jalon],
        }));
      }),

    cocherJalon: (coupleId, moiId, projetId, jalonId, fait) =>
      surJalon(coupleId, moiId, projetId, jalonId, (projet) => {
        const jalon = projet.jalons.find((j) => j.id === jalonId)!;
        if (fait !== undefined && fait === jalonFait(jalon)) return projet;
        // `basculerJalon` vient du partagé : rien d'autre ne peut modifier
        // l'état d'un jalon.
        return basculerJalon(projet, jalonId, moiId);
      }),

    modifierJalon: (coupleId, moiId, projetId, jalonId, m) =>
      avecAcces(coupleId, moiId, async () => {
        if (
          (m.titre !== undefined && !texte(m.titre)) ||
          (m.echeance != null && !estJourCivil(m.echeance)) ||
          (m.assigneA != null && !(await estDuCouple(coupleId, m.assigneA)))
        ) {
          return { ok: false, motif: 'donnees_invalides' };
        }

        return surJalon(coupleId, moiId, projetId, jalonId, (projet) => ({
          ...projet,
          jalons: projet.jalons.map((jalon) =>
            jalon.id !== jalonId
              ? jalon
              : {
                  ...jalon,
                  ...(m.titre !== undefined ? { titre: texte(m.titre) } : {}),
                  ...(m.echeance !== undefined
                    ? { echeance: m.echeance ?? undefined }
                    : {}),
                  ...(m.assigneA !== undefined
                    ? { assigneA: m.assigneA ?? undefined }
                    : {}),
                },
          ),
        }));
      }),

    deplacerJalon: (coupleId, moiId, projetId, jalonId, sens) =>
      surJalon(coupleId, moiId, projetId, jalonId, (projet) =>
        deplacerJalon(projet, jalonId, sens),
      ),

    supprimerJalon: (coupleId, moiId, projetId, jalonId) =>
      surJalon(coupleId, moiId, projetId, jalonId, (projet) => ({
        ...projet,
        jalons: projet.jalons.filter((j) => j.id !== jalonId),
      })),

    archiverProjet: (coupleId, moiId, projetId, archive) =>
      surProjet(coupleId, moiId, projetId, (projet) => {
        const { archiveLe, ...sansArchive } = projet;
        return archive
          ? { ...projet, archiveLe: archiveLe ?? new Date().toISOString() }
          : sansArchive;
      }),

    proposerInitiative: (coupleId, moiId, titre, categorie) =>
      avecAcces(coupleId, moiId, async () => {
        const propre = titre.trim();
        if (!propre || !CATEGORIES_SORTIE.some((c) => c.code === categorie)) {
          return { ok: false, motif: 'donnees_invalides' };
        }

        const initiative: Initiative = {
          id: randomUUID(),
          titre: propre,
          categorie,
          etat: 'idee',
          proposeePar: moiId,
          proposeeLe: new Date().toISOString(),
        };
        await depot.viePratique.enregistrerInitiative(coupleId, initiative);
        return { ok: true, valeur: initiative };
      }),

    programmerInitiative: (coupleId, moiId, id, prevuePour) =>
      surInitiative(coupleId, moiId, id, (initiative) => {
        if (!estJourCivil(prevuePour)) return 'donnees_invalides';
        if (initiative.etat === 'vecue') return 'etat_incompatible';
        return programmer(initiative, prevuePour);
      }),

    vivreInitiative: (coupleId, moiId, id, souvenir) =>
      surInitiative(coupleId, moiId, id, (initiative) =>
        // Les deux l'ont notée : la première date reste la bonne.
        marquerVecue(initiative, texte(souvenir), initiative.vecueLe),
      ),

    modifierInitiative: (coupleId, moiId, id, m) =>
      surInitiative(coupleId, moiId, id, (initiative) => {
        // Un jour de marge : le téléphone peut être en avance sur le serveur.
        const demain = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
        if (
          (m.titre !== undefined && !texte(m.titre)) ||
          (m.categorie !== undefined &&
            !CATEGORIES_SORTIE.some((c) => c.code === m.categorie)) ||
          (m.vecueLe !== undefined &&
            (!estJourCivil(m.vecueLe) || m.vecueLe > demain))
        ) {
          return 'donnees_invalides';
        }
        if (
          initiative.etat !== 'vecue' &&
          (m.vecueLe !== undefined || m.souvenir !== undefined)
        ) {
          return 'etat_incompatible';
        }

        return {
          ...initiative,
          ...(m.titre !== undefined ? { titre: texte(m.titre) } : {}),
          ...(m.categorie !== undefined ? { categorie: m.categorie } : {}),
          ...(m.souvenir !== undefined
            ? { souvenir: texte(m.souvenir) || undefined }
            : {}),
          // Midi : le jour reste le même dans tous les fuseaux du couple.
          ...(m.vecueLe !== undefined &&
          m.vecueLe !== initiative.vecueLe?.slice(0, 10)
            ? { vecueLe: `${m.vecueLe}T12:00:00.000Z` }
            : {}),
        };
      }),

    deprogrammerInitiative: (coupleId, moiId, id) =>
      surInitiative(coupleId, moiId, id, (initiative) =>
        initiative.etat === 'vecue'
          ? 'etat_incompatible'
          : deprogrammer(initiative),
      ),

    rouvrirInitiative: (coupleId, moiId, id) =>
      surInitiative(coupleId, moiId, id, (initiative) =>
        initiative.etat === 'vecue' ? rouvrir(initiative) : initiative,
      ),

    supprimerInitiative: (coupleId, moiId, id) =>
      avecAcces(coupleId, moiId, async () => {
        const existait = await depot.viePratique.supprimerInitiative(coupleId, id);
        return existait ? { ok: true } : { ok: false, motif: 'introuvable' };
      }),
  };
}
