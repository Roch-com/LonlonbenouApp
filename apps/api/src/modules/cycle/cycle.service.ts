/**
 * Pôle ④ — Cycle & fertilité, côté serveur.
 *
 * Même principe que les axes : **le serveur rejoue `vuePartenaire`** et ne rend
 * que l'objet déjà mis en forme selon le niveau choisi. Les dates de règles,
 * les symptômes et le jour du cycle ne franchissent jamais la frontière quand
 * c'est le partenaire qui demande — il n'y a donc rien à filtrer côté client,
 * et rien qu'un client puisse oublier de masquer.
 *
 * Deuxième règle, propre à ce pôle et plus stricte que partout ailleurs :
 * **une seule personne écrit**. `estLaPorteuse` garde chaque écriture, le
 * niveau de partage inclus. Ce n'est pas un consentement réciproque et cela ne
 * passe surtout pas par `basculerConsentement` — un partage mutuel se négocie à
 * deux, celui-ci ne se négocie pas du tout.
 */

import { randomUUID } from 'node:crypto';
import {
  ajouterJours,
  basculerOuvertureCycle,
  definirNiveauCycle,
  DUREE_REGLES_MAX,
  DUREE_CYCLE_MAX,
  DUREE_CYCLE_MIN,
  estLaPorteuse,
  ENERGIES,
  ENVIES_INTIMES,
  etatDuCycle,
  FLUX,
  HUMEURS_CYCLE,
  joursEntre,
  LONGUEUR_NOTE_SYMPTOME,
  niveauxDisponibles,
  OUVERTURES_CYCLE,
  ouverturesPossibles,
  SYMPTOMES,
  vuePartenaire,
  type Intensite,
  type JourneeCycle,
  type NiveauCycle,
  type OuvertureCycle,
  type PartageCycle,
  type PartenaireId,
  type Regles,
  type Symptome,
  type TypeSymptome,
  type VuePartenaire,
} from '@lonlonbenu/shared';
import type { CoupleServeur, Depot } from '../../domaine/depot.ts';

export type RefusCycle =
  | 'couple_introuvable'
  | 'non_membre'
  | 'couple_dissocie'
  | 'cycle_non_declare'
  | 'pas_la_porteuse'
  | 'niveau_indisponible'
  | 'donnees_invalides'
  | 'date_future'
  | 'regles_trop_longues'
  | 'regles_en_double'
  | 'introuvable';

/** Ce que la personne concernée voit : son cycle, entier. */
export interface VuePorteuse {
  role: 'porteuse';
  niveau: NiveauCycle;
  /** Durée annoncée, si la personne concernée en a fixé une. */
  dureeDeclaree?: number;
  /** Mode « désir d'enfant ». Jamais rendu au partenaire. */
  desirEnfant?: boolean;
  /** Rappels privés. Jamais rendu au partenaire. */
  rappels?: boolean;
  /** Ce qu'elle ouvre à l'autre en plus du niveau. */
  ouvertures: readonly OuvertureCycle[];
  regles: Regles[];
  symptomes: Symptome[];
  journees: JourneeCycle[];
  etat?: ReturnType<typeof etatDuCycle>;
}

/** Ce que l'autre voit : uniquement la projection autorisée. */
export interface VueAutre {
  role: 'partenaire';
  vue: VuePartenaire;
}

export type VueCycle = VuePorteuse | VueAutre;

export interface ServiceCycle {
  declarer(
    coupleId: string,
    auteurId: PartenaireId,
    porteuseId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusCycle; partage?: PartageCycle }>;
  lire(
    coupleId: string,
    lecteurId: PartenaireId,
    /** Jour civil du téléphone, à un jour près de celui du serveur. */
    jour?: string,
  ): Promise<{ ok: boolean; motif?: RefusCycle; vue?: VueCycle }>;
  definirNiveau(
    coupleId: string,
    auteurId: PartenaireId,
    niveau: NiveauCycle,
  ): Promise<{ ok: boolean; motif?: RefusCycle; partage?: PartageCycle }>;
  /** Ouvre ou ferme une information à l'autre. Réservé à la personne concernée. */
  definirOuverture(
    coupleId: string,
    auteurId: PartenaireId,
    ouverture: OuvertureCycle,
    actif: boolean,
  ): Promise<{ ok: boolean; motif?: RefusCycle; partage?: PartageCycle }>;
  /** Mode « désir d'enfant » (§8.13). Réservé à la personne concernée. */
  definirDesirEnfant(
    coupleId: string,
    auteurId: PartenaireId,
    actif: boolean,
  ): Promise<{ ok: boolean; motif?: RefusCycle; partage?: PartageCycle }>;
  /** Rappels privés. Réservé à la personne concernée. */
  definirRappels(
    coupleId: string,
    auteurId: PartenaireId,
    actif: boolean,
  ): Promise<{ ok: boolean; motif?: RefusCycle; partage?: PartageCycle }>;
  /** Arrête le suivi et efface tout ce qui a été saisi. */
  arreter(
    coupleId: string,
    auteurId: PartenaireId,
  ): Promise<{ ok: boolean; motif?: RefusCycle }>;
  /** Durée annoncée, ou `undefined` pour revenir au calcul observé. */
  definirDuree(
    coupleId: string,
    auteurId: PartenaireId,
    duree: number | undefined,
  ): Promise<{ ok: boolean; motif?: RefusCycle; partage?: PartageCycle }>;
  enregistrerRegles(
    coupleId: string,
    auteurId: PartenaireId,
    debutLe: string,
    finLe?: string,
  ): Promise<{ ok: boolean; motif?: RefusCycle }>;
  /** Corrige une entrée. Une fin absente retire la fin saisie. */
  modifierRegles(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
    debutLe: string,
    finLe?: string,
  ): Promise<{ ok: boolean; motif?: RefusCycle }>;
  supprimerRegles(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusCycle }>;
  noterJournee(
    coupleId: string,
    auteurId: PartenaireId,
    journee: JourneeCycle,
  ): Promise<{ ok: boolean; motif?: RefusCycle }>;
  noterSymptome(
    coupleId: string,
    auteurId: PartenaireId,
    date: string,
    type: TypeSymptome,
    intensite: Intensite,
    note?: string,
  ): Promise<{ ok: boolean; motif?: RefusCycle }>;
  retirerSymptome(
    coupleId: string,
    auteurId: PartenaireId,
    id: string,
  ): Promise<{ ok: boolean; motif?: RefusCycle }>;
}

const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}$/;

const jourDuServeur = () => new Date().toISOString().slice(0, 10);

/** Un jour qui existe : « 2026-02-31 » a la bonne forme et n'en est pas un. */
function jourReel(jour: unknown): jour is string {
  return (
    typeof jour === 'string' &&
    FORMAT_JOUR.test(jour) &&
    !jour.startsWith('0000') &&
    ajouterJours(jour, 0) === jour
  );
}

/**
 * Refus éventuel d'une date saisie. Un jour d'avance est toléré : il fait déjà
 * demain à l'est du serveur, et refuser la date du jour de quelqu'un serait
 * incompréhensible.
 */
function refusDeDate(jour: unknown): RefusCycle | undefined {
  if (!jourReel(jour)) return 'donnees_invalides';
  if (joursEntre(jourDuServeur(), jour) > 1) return 'date_future';
  return undefined;
}

/** Contrôle commun à la saisie et à la correction d'une période. */
function refusDePeriode(
  existantes: readonly Regles[],
  debutLe: string,
  finLe: string | undefined,
): RefusCycle | undefined {
  const refus = refusDeDate(debutLe) ?? (finLe ? refusDeDate(finLe) : undefined);
  if (refus) return refus;

  const fin = finLe ?? debutLe;
  if (fin < debutLe) return 'donnees_invalides';
  if (joursEntre(debutLe, fin) + 1 > DUREE_REGLES_MAX) return 'regles_trop_longues';

  // Deux périodes qui se recouvrent fausseraient tous les intervalles.
  const chevauche = existantes.some(
    (r) => debutLe <= (r.finLe ?? r.debutLe) && r.debutLe <= fin,
  );
  return chevauche ? 'regles_en_double' : undefined;
}

/** Le jour civil du téléphone, s'il est plausible ; sinon celui du serveur. */
function jourDeLecture(jour: string | undefined): string {
  const serveur = jourDuServeur();
  return jourReel(jour) && Math.abs(joursEntre(serveur, jour)) <= 1
    ? jour
    : serveur;
}

async function autoriser(
  depot: Depot,
  coupleId: string,
  lecteurId: PartenaireId,
): Promise<{ couple: CoupleServeur } | { motif: RefusCycle }> {
  const enregistrement = await depot.couples.parId(coupleId);
  if (!enregistrement) return { motif: 'couple_introuvable' };
  if (enregistrement.dissocieLe) return { motif: 'couple_dissocie' };
  if (!enregistrement.couple.partenaires.some((p) => p.id === lecteurId)) {
    return { motif: 'non_membre' };
  }
  return { couple: enregistrement };
}

/** Toute écriture repasse par ici : membre du couple **et** personne concernée. */
async function autoriserEcriture(
  depot: Depot,
  coupleId: string,
  auteurId: PartenaireId,
): Promise<{ partage: PartageCycle } | { motif: RefusCycle }> {
  const acces = await autoriser(depot, coupleId, auteurId);
  if ('motif' in acces) return { motif: acces.motif };

  const partage = await depot.cycle.partage(coupleId);
  if (!partage) return { motif: 'cycle_non_declare' };
  if (!estLaPorteuse(partage, auteurId)) return { motif: 'pas_la_porteuse' };

  return { partage };
}

export function creerServiceCycle(depot: Depot): ServiceCycle {
  return {
    async declarer(coupleId, auteurId, porteuseId) {
      const acces = await autoriser(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      if (!acces.couple.couple.partenaires.some((p) => p.id === porteuseId)) {
        return { ok: false, motif: 'non_membre' };
      }
      // On ne se déclare que soi-même. Désigner l'autre déciderait à sa place,
      // et lui passer un carnet déjà rempli le lui donnerait à lire en entier.
      if (porteuseId !== auteurId) return { ok: false, motif: 'pas_la_porteuse' };

      const existant = await depot.cycle.partage(coupleId);
      // Une fois déclarée, seule la personne concernée peut changer ce réglage :
      // sinon l'autre pourrait se désigner à sa place et lire son cycle.
      if (existant && !estLaPorteuse(existant, auteurId)) {
        return { ok: false, motif: 'pas_la_porteuse' };
      }
      // Se redéclarer ne change rien : ni la durée, ni les modes choisis.
      if (existant) return { ok: true, partage: existant };

      const partage: PartageCycle = {
        porteuseId,
        niveau: 'aucun',
        majLe: new Date().toISOString(),
      };
      await depot.cycle.definirPartage(coupleId, partage);
      return { ok: true, partage };
    },

    async lire(coupleId, lecteurId, jour) {
      const acces = await autoriser(depot, coupleId, lecteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const partage = await depot.cycle.partage(coupleId);
      if (!partage) {
        // Rien n’est déclaré : les deux voient la même absence, et elle est
        // dite pour ce qu’elle est. Un écran qui confondrait ce cas avec
        // « déclaré mais non partagé » proposerait au partenaire de se
        // déclarer à la place de la personne concernée.
        return {
          ok: true,
          vue: {
            role: 'partenaire',
            vue: vuePartenaire(undefined, 'aucun', false),
          },
        };
      }

      const [regles, journees] = await Promise.all([
        depot.cycle.regles(coupleId),
        depot.cycle.journees(coupleId),
      ]);
      const aujourdhui = jourDeLecture(jour);
      const etat = etatDuCycle(regles, aujourdhui, partage.dureeDeclaree, journees);

      if (estLaPorteuse(partage, lecteurId)) {
        return {
          ok: true,
          vue: {
            role: 'porteuse',
            niveau: partage.niveau,
            dureeDeclaree: partage.dureeDeclaree,
            desirEnfant: partage.desirEnfant,
            rappels: partage.rappels,
            ouvertures: partage.ouvertures ?? [],
            regles,
            symptomes: await depot.cycle.symptomes(coupleId),
            journees,
            etat,
          },
        };
      }

      // Le partenaire ne reçoit que la projection : `vuePartenaire` décide de
      // la forme même de l'objet, et n'y met que ce qu'elle a ouvert.
      return {
        ok: true,
        vue: {
          role: 'partenaire',
          vue: vuePartenaire(
            etat,
            partage.niveau,
            true,
            journees.find((j) => j.date === aujourdhui),
            {
              ouvertures: partage.ouvertures ?? [],
              // Lus seulement s'ils sont ouverts.
              symptomes: partage.ouvertures?.includes('symptomes')
                ? await depot.cycle.symptomes(coupleId)
                : [],
              jour: aujourdhui,
            },
          ),
        },
      };
    },

    async definirNiveau(coupleId, auteurId, niveau) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      if (!niveauxDisponibles().some((n) => n.code === niveau)) {
        return { ok: false, motif: 'niveau_indisponible' };
      }

      // `definirNiveauCycle` lève si l'auteur n'est pas la personne concernée :
      // la règle vit dans le modèle partagé, le serveur ne la réécrit pas.
      const partage = definirNiveauCycle(acces.partage, auteurId, niveau);
      await depot.cycle.definirPartage(coupleId, partage);
      return { ok: true, partage };
    },

    async definirOuverture(coupleId, auteurId, ouverture, actif) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      if (!OUVERTURES_CYCLE.some((o) => o.code === ouverture)) {
        return { ok: false, motif: 'donnees_invalides' };
      }
      if (actif && !ouverturesPossibles(acces.partage.niveau)) {
        return { ok: false, motif: 'niveau_indisponible' };
      }

      // Rien n'est annoncé à l'autre, dans un sens comme dans l'autre : fermer
      // est un droit, et le lui dire en ferait une dette.
      const partage = basculerOuvertureCycle(
        acces.partage,
        auteurId,
        ouverture,
        actif,
      );
      await depot.cycle.definirPartage(coupleId, partage);
      return { ok: true, partage };
    },

    async definirDesirEnfant(coupleId, auteurId, actif) {
      // Même garde que le niveau et la durée : ce réglage décrit un projet
      // qui passe par le corps de la personne concernée, et l'autre n'a rien
      // à y écrire — même en étant membre du couple.
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const partage: PartageCycle = {
        ...acces.partage,
        desirEnfant: actif,
        majLe: new Date().toISOString(),
      };
      await depot.cycle.definirPartage(coupleId, partage);
      return { ok: true, partage };
    },

    async definirRappels(coupleId, auteurId, actif) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const partage: PartageCycle = {
        ...acces.partage,
        rappels: actif,
        majLe: new Date().toISOString(),
      };
      await depot.cycle.definirPartage(coupleId, partage);
      return { ok: true, partage };
    },

    async arreter(coupleId, auteurId) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      // Aucune notification à l'autre : s'arrêter est un droit, pas un message.
      await depot.cycle.effacerPourCouple(coupleId);
      return { ok: true };
    },

    async definirDuree(coupleId, auteurId, duree) {
      // Même garde que le niveau : la durée décrit le corps de la personne
      // concernée, l'autre n'a rien à y écrire.
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      if (
        duree !== undefined &&
        (!Number.isInteger(duree) ||
          duree < DUREE_CYCLE_MIN ||
          duree > DUREE_CYCLE_MAX)
      ) {
        return { ok: false, motif: 'donnees_invalides' };
      }

      const partage: PartageCycle = {
        ...acces.partage,
        dureeDeclaree: duree,
        majLe: new Date().toISOString(),
      };
      await depot.cycle.definirPartage(coupleId, partage);
      return { ok: true, partage };
    },

    async enregistrerRegles(coupleId, auteurId, debutLe, finLe) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const regles = await depot.cycle.regles(coupleId);
      const existante = regles.find((r) => r.debutLe === debutLe);
      // Ressaisir le même premier jour complète l'entrée, sans effacer une fin
      // déjà notée.
      const fin = finLe ?? existante?.finLe;
      const refus = refusDePeriode(
        regles.filter((r) => r !== existante),
        debutLe,
        fin,
      );
      if (refus) return { ok: false, motif: refus };

      await depot.cycle.ajouterRegles(coupleId, {
        id: existante?.id ?? randomUUID(),
        debutLe,
        finLe: fin,
        saisiLe: existante?.saisiLe ?? new Date().toISOString(),
      });
      return { ok: true };
    },

    async modifierRegles(coupleId, auteurId, id, debutLe, finLe) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const regles = await depot.cycle.regles(coupleId);
      const existante = regles.find((r) => r.id === id);
      if (!existante) return { ok: false, motif: 'introuvable' };

      const refus = refusDePeriode(
        regles.filter((r) => r.id !== id),
        debutLe,
        finLe,
      );
      if (refus) return { ok: false, motif: refus };

      // Le premier jour est la clé d'une entrée. S'il change, on écrit la
      // nouvelle avant de retirer l'ancienne : une coupure entre les deux
      // laisse un doublon visible, jamais une date perdue.
      const deplacee = debutLe !== existante.debutLe;
      await depot.cycle.ajouterRegles(coupleId, {
        id: deplacee ? randomUUID() : id,
        debutLe,
        finLe,
        saisiLe: existante.saisiLe,
      });
      if (deplacee) await depot.cycle.supprimerRegles(coupleId, id);
      return { ok: true };
    },

    async noterJournee(coupleId, auteurId, journee) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const refus = refusDeDate(journee.date);
      if (refus) return { ok: false, motif: refus };

      const { date, energie, humeur, flux, testOvulation, intimite } = journee;
      const valide =
        (energie === undefined || ENERGIES.some((e) => e.valeur === energie)) &&
        (humeur === undefined || HUMEURS_CYCLE.some((h) => h.code === humeur)) &&
        (flux === undefined || FLUX.some((f) => f.valeur === flux)) &&
        (intimite === undefined ||
          ENVIES_INTIMES.some((e) => e.code === intimite)) &&
        (testOvulation === undefined ||
          testOvulation === 'negatif' ||
          testOvulation === 'positif');
      if (!valide) return { ok: false, motif: 'donnees_invalides' };

      await depot.cycle.noterJournee(coupleId, {
        date,
        energie,
        humeur,
        flux,
        testOvulation,
        intimite,
      });
      return { ok: true };
    },

    async supprimerRegles(coupleId, auteurId, id) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      await depot.cycle.supprimerRegles(coupleId, id);
      return { ok: true };
    },

    async noterSymptome(coupleId, auteurId, date, type, intensite, note) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      const refus = refusDeDate(date);
      if (refus) return { ok: false, motif: refus };
      if (
        ![1, 2, 3].includes(intensite) ||
        !SYMPTOMES.some((s) => s.code === type) ||
        (note !== undefined &&
          (typeof note !== 'string' || note.length > LONGUEUR_NOTE_SYMPTOME))
      ) {
        return { ok: false, motif: 'donnees_invalides' };
      }

      await depot.cycle.noterSymptome(coupleId, {
        id: randomUUID(),
        date,
        type,
        intensite,
        note: note?.trim() || undefined,
      });
      return { ok: true };
    },

    async retirerSymptome(coupleId, auteurId, id) {
      const acces = await autoriserEcriture(depot, coupleId, auteurId);
      if ('motif' in acces) return { ok: false, motif: acces.motif };

      await depot.cycle.retirerSymptome(coupleId, id);
      return { ok: true };
    },
  };
}
