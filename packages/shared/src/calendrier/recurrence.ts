/**
 * Pôle ③ — ce qui revient : un dîner du vendredi, un anniversaire.
 *
 * Une seule ligne en base et des dates calculées, plutôt qu'une ligne par
 * occurrence : corriger l'heure ne demande pas de retrouver cinquante copies,
 * et supprimer n'en laisse aucune derrière.
 *
 * On décale le **jour** et on garde l'heure telle qu'elle est écrite. Ajouter
 * des millisecondes ferait glisser un rendez-vous de 19 h à 20 h au changement
 * d'heure.
 */
import { ajouterJours, ajouterMois, joursEntre } from '../temps/jours';
import type { Evenement, Repetition } from '../types/calendrier';
import { debutEnMs, estPasse } from './agenda';

function jourNumero(premier: string, repetition: Repetition, n: number): string {
  if (repetition === 'semaine') return ajouterJours(premier, 7 * n);
  return ajouterMois(premier, repetition === 'mois' ? n : 12 * n);
}

/** Combien de périodes sont passées avant ce jour. Jamais trop, parfois une de moins. */
function periodesAvant(
  premier: string,
  repetition: Repetition,
  jour: string,
): number {
  const jours = joursEntre(premier, jour);
  const longueur = { semaine: 7, mois: 31, annee: 366 }[repetition];
  return Math.max(0, Math.floor(jours / longueur) - 1);
}

function occurrence(evenement: Evenement, n: number): Evenement {
  if (n === 0 || !evenement.repetition) return evenement;
  const premier = evenement.debut.slice(0, 10);
  const jour = jourNumero(premier, evenement.repetition, n);
  const fin = evenement.fin;
  return {
    ...evenement,
    debut: jour + evenement.debut.slice(10),
    ...(fin
      ? { fin: ajouterJours(jour, joursEntre(premier, fin)) + fin.slice(10) }
      : {}),
  };
}

/** Le jour qui désigne une occurrence dans sa série, `YYYY-MM-DD`. */
export const dateDOccurrence = (evenement: Evenement): string =>
  evenement.debut.slice(0, 10);

const estRetiree = (serie: Evenement, candidate: Evenement): boolean =>
  !!serie.datesRetirees?.includes(dateDOccurrence(candidate));

/** L'occurrence de ce jour-là, ou rien si la série n'y passe pas (ou plus). */
export function occurrenceDu(
  evenement: Evenement,
  jour: string,
): Evenement | undefined {
  if (!evenement.repetition) return undefined;
  return occurrencesEntre(evenement, jour, jour).find(
    (candidate) => dateDOccurrence(candidate) === jour,
  );
}

/**
 * Retire une date de la série. `undefined` si elle n'en fait pas partie : une
 * date déjà retirée par l'autre ne se retire pas deux fois.
 */
export function sansLaDate(evenement: Evenement, jour: string) {
  if (!occurrenceDu(evenement, jour)) return undefined;
  return {
    ...evenement,
    datesRetirees: [...(evenement.datesRetirees ?? []), jour].sort(),
  };
}

/**
 * Ce qui reste des dates retirées quand la série change. Celles où elle ne
 * passe plus n'ont plus de sens ; les autres ne doivent pas réapparaître.
 */
export function datesRetireesApres(
  evenement: Evenement,
  retirees: readonly string[] | undefined,
): string[] | undefined {
  const { datesRetirees: _, ...serie } = evenement;
  const gardees = retirees?.filter((jour) => occurrenceDu(serie, jour));
  return gardees?.length ? gardees : undefined;
}

/**
 * L'occurrence en cours ou à venir. L'événement lui-même s'il ne revient pas,
 * ou si sa date est illisible : il doit rester visible pour être corrigé.
 */
export function prochaineOccurrence(
  evenement: Evenement,
  maintenant: string,
): Evenement {
  if (!evenement.repetition || !Number.isFinite(debutEnMs(evenement))) {
    return evenement;
  }
  const premier = evenement.debut.slice(0, 10);
  let n = periodesAvant(premier, evenement.repetition, maintenant);
  let candidate = occurrence(evenement, n);
  while (estPasse(candidate, maintenant) || estRetiree(evenement, candidate)) {
    n += 1;
    candidate = occurrence(evenement, n);
  }
  return candidate;
}

/** Les occurrences qui commencent entre deux jours, bornes comprises. */
export function occurrencesEntre(
  evenement: Evenement,
  premierJour: string,
  dernierJour: string,
): Evenement[] {
  if (!evenement.repetition || !Number.isFinite(debutEnMs(evenement))) {
    return [evenement];
  }
  const trouvees: Evenement[] = [];
  const premier = evenement.debut.slice(0, 10);
  for (
    let n = periodesAvant(premier, evenement.repetition, premierJour);
    jourNumero(premier, evenement.repetition, n) <= dernierJour;
    n += 1
  ) {
    const candidate = occurrence(evenement, n);
    if (
      dateDOccurrence(candidate) >= premierJour &&
      !estRetiree(evenement, candidate)
    ) {
      trouvees.push(candidate);
    }
  }
  return trouvees;
}
