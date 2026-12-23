/**
 * Pôle ④ — rappels privés de la personne concernée.
 *
 * Ils ne passent pas par `rappelsDus`, et c'est délibéré : là-bas, « un rappel
 * s'adresse toujours aux deux ». Ici c'est l'exact inverse — un seul
 * destinataire possible, et l'autre ne doit pas même savoir qu'il est parti.
 *
 * D'où un texte qui ne nomme rien. Une notification s'affiche sur un écran
 * verrouillé, posé sur une table, à la vue de n'importe qui.
 */

import { joursEntre } from '../temps/jours';
import type { PartageCycle, Regles } from '../types/cycle';
import type { EtatCycle } from './calcul';
import { fenetreFertile } from './fertilite';

export const TEXTE_RAPPEL_PRIVE =
  'Un repère de votre carnet personnel approche. Ouvrez l’application pour le voir.';

/** Prévenir deux jours avant : assez pour s'organiser, pas assez pour oublier. */
const JOURS_AVANT_RAPPEL = 2;

export interface RappelPriveCycle {
  /**
   * Une seule fois par cycle et par repère. Porte l'identifiant de la saisie,
   * jamais sa date : les clés émises sont conservées à part, et survivraient à
   * l'effacement du carnet.
   */
  cle: string;
  destinataireId: string;
  texte: string;
}

export function rappelsPrivesDuCycle(
  partage: PartageCycle | undefined,
  etat: EtatCycle | undefined,
  regles: readonly Regles[],
  maintenant: string = new Date().toISOString(),
): RappelPriveCycle[] {
  const saisie = regles.find((r) => r.debutLe === etat?.debutDernieresRegles);
  if (!partage?.rappels || !etat || !saisie) return [];

  const jour = maintenant.slice(0, 10);
  const approche = (repere: string) => {
    const ecart = joursEntre(jour, repere);
    return ecart >= 0 && ecart <= JOURS_AVANT_RAPPEL;
  };
  const rappel = (sorte: string): RappelPriveCycle => ({
    cle: `cycle:${sorte}:${saisie.id}`,
    destinataireId: partage.porteuseId,
    texte: TEXTE_RAPPEL_PRIVE,
  });

  const rappels: RappelPriveCycle[] = [];
  // Cycles irréguliers : on prévient dès le début de la fourchette.
  const repere = etat.estimations.irregulier
    ? etat.prochainesReglesEntre.debut
    : etat.prochainesReglesLe;
  if (approche(repere)) rappels.push(rappel('regles'));

  if (partage.desirEnfant) {
    const fenetre = fenetreFertile(
      etat.debutDernieresRegles,
      etat.estimations,
      etat.ovulationParTest ? etat.ovulationLe : undefined,
    );
    if (approche(fenetre.debut)) rappels.push(rappel('fenetre'));
  }
  return rappels;
}
