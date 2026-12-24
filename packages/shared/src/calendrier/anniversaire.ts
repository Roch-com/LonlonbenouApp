/**
 * L'anniversaire de l'un, dans l'agenda des deux.
 *
 * L'agenda est lisible du serveur, le profil non : l'année de naissance ne
 * passe donc jamais de l'un à l'autre. L'événement commence à la prochaine
 * date, et revient chaque année.
 */
import { ajouterMois } from '../temps/jours';
import type { Evenement } from '../types/calendrier';

/** Trois jours : le temps de préparer quelque chose. */
const RAPPEL_HEURES = 72;

const titrePour = (prenom: string) => `Anniversaire de ${prenom}`;

export function evenementAnniversaire(
  prenom: string,
  /** `AAAA-MM-JJ`. */
  naissance: string,
  /** `AAAA-MM-JJ`. */
  aujourdhui: string,
) {
  const ecart = Number(aujourdhui.slice(0, 4)) - Number(naissance.slice(0, 4));
  const cetteAnnee = ajouterMois(naissance, 12 * ecart);
  return {
    titre: titrePour(prenom),
    categorie: 'a_deux',
    debut:
      cetteAnnee >= aujourdhui
        ? cetteAnnee
        : ajouterMois(naissance, 12 * (ecart + 1)),
    journeeEntiere: true,
    rappelHeures: RAPPEL_HEURES,
    repetition: 'annee',
  } as const satisfies Partial<Evenement>;
}

/** Celui que cette personne a déjà posé pour elle-même. */
export function anniversaireDansAgenda(
  evenements: readonly Evenement[],
  moiId: string,
  prenom: string,
): Evenement | undefined {
  return evenements.find(
    (e) =>
      e.creePar === moiId &&
      e.repetition === 'annee' &&
      e.journeeEntiere &&
      e.titre === titrePour(prenom),
  );
}
