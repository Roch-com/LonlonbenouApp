/**
 * Accès serveur à la vie pratique.
 *
 * Tout part et revient en clair : ces données sont `couple` par construction,
 * il n'y a rien à filtrer ni à sceller. Le serveur pose la visibilité et
 * n'accepte pas qu'on la lui dicte.
 */
import type {
  CategorieEvenement,
  CategorieProjet,
  CategorieSortie,
  Evenement,
  Initiative,
  Projet,
  Repetition,
} from '@lonlonbenu/shared';
import { appeler } from '@/lib/api/client';

export interface VueViePratiqueServeur {
  evenements: Evenement[];
  projets: Projet[];
  initiatives: Initiative[];
}

export function lireViePratique(coupleId: string): Promise<VueViePratiqueServeur> {
  return appeler<VueViePratiqueServeur>(`/couples/${coupleId}/vie-pratique`);
}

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

/** Ce qu'un formulaire de projet rend. `null` efface le champ. */
export interface SaisieProjet {
  titre: string;
  categorie: CategorieProjet | null;
  intention: string | null;
  echeance: string | null;
  /** Projet surprise : caché à l'autre jusqu'à ce jour. */
  revelerLe: string | null;
}

export interface SaisieJalon {
  titre: string;
  echeance: string | null;
  /** `null` : l'étape revient aux deux (§8.10). */
  assigneA: string | null;
}

export interface CorrectionInitiative {
  titre: string;
  categorie: CategorieSortie;
  /** Une fois vécue seulement. */
  souvenir?: string | null;
  vecueLe?: string;
}

export function ajouterEvenementServeur(
  coupleId: string,
  brouillon: BrouillonEvenement,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/evenements`, {
    methode: 'POST',
    corps: brouillon,
  });
}

export function modifierEvenementServeur(
  coupleId: string,
  id: string,
  brouillon: BrouillonEvenement,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/evenements/${id}`, {
    methode: 'PUT',
    corps: brouillon,
  });
}

export function supprimerEvenementServeur(
  coupleId: string,
  id: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/evenements/${id}`, {
    methode: 'DELETE',
  });
}

const uneDate = (coupleId: string, id: string, jour: string) =>
  `/couples/${coupleId}/vie-pratique/evenements/${id}/dates/${jour}`;

export function modifierUneDateServeur(
  coupleId: string,
  id: string,
  jour: string,
  brouillon: BrouillonEvenement,
): Promise<unknown> {
  return appeler(uneDate(coupleId, id, jour), {
    methode: 'POST',
    corps: brouillon,
  });
}

export function supprimerUneDateServeur(
  coupleId: string,
  id: string,
  jour: string,
): Promise<unknown> {
  return appeler(uneDate(coupleId, id, jour), { methode: 'DELETE' });
}

export function creerProjetServeur(
  coupleId: string,
  saisie: SaisieProjet,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/projets`, {
    methode: 'POST',
    corps: saisie,
  });
}

export function modifierProjetServeur(
  coupleId: string,
  projetId: string,
  saisie: SaisieProjet,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/projets/${projetId}`, {
    methode: 'PUT',
    corps: saisie,
  });
}

export function supprimerProjetServeur(
  coupleId: string,
  projetId: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/projets/${projetId}`, {
    methode: 'DELETE',
  });
}

export function ajouterJalonServeur(
  coupleId: string,
  projetId: string,
  saisie: SaisieJalon,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/projets/${projetId}/jalons`, {
    methode: 'POST',
    corps: saisie,
  });
}

export function cocherJalonServeur(
  coupleId: string,
  projetId: string,
  jalonId: string,
  /** L'état voulu : deux personnes qui cochent ensemble ne se défont pas. */
  fait: boolean,
): Promise<unknown> {
  return appeler(
    `/couples/${coupleId}/vie-pratique/projets/${projetId}/jalons/${jalonId}`,
    { methode: 'PUT', corps: { fait } },
  );
}

export function modifierJalonServeur(
  coupleId: string,
  projetId: string,
  jalonId: string,
  saisie: SaisieJalon,
): Promise<unknown> {
  return appeler(
    `/couples/${coupleId}/vie-pratique/projets/${projetId}/jalons/${jalonId}/contenu`,
    { methode: 'PUT', corps: saisie },
  );
}

export function deplacerJalonServeur(
  coupleId: string,
  projetId: string,
  jalonId: string,
  sens: 'haut' | 'bas',
): Promise<unknown> {
  return appeler(
    `/couples/${coupleId}/vie-pratique/projets/${projetId}/jalons/${jalonId}/rang`,
    { methode: 'PUT', corps: { sens } },
  );
}

export function supprimerJalonServeur(
  coupleId: string,
  projetId: string,
  jalonId: string,
): Promise<unknown> {
  return appeler(
    `/couples/${coupleId}/vie-pratique/projets/${projetId}/jalons/${jalonId}`,
    { methode: 'DELETE' },
  );
}

export function archiverProjetServeur(
  coupleId: string,
  projetId: string,
  archive: boolean,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/projets/${projetId}/archive`, {
    methode: 'PUT',
    corps: { archive },
  });
}

export function proposerInitiativeServeur(
  coupleId: string,
  titre: string,
  categorie: CategorieSortie,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/initiatives`, {
    methode: 'POST',
    corps: { titre, categorie },
  });
}

export function programmerInitiativeServeur(
  coupleId: string,
  id: string,
  prevuePour: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/initiatives/${id}`, {
    methode: 'PUT',
    corps: { action: 'programmer', prevuePour },
  });
}

export function vivreInitiativeServeur(
  coupleId: string,
  id: string,
  souvenir?: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/initiatives/${id}`, {
    methode: 'PUT',
    corps: { action: 'vivre', souvenir },
  });
}

export function corrigerInitiativeServeur(
  coupleId: string,
  id: string,
  correction: CorrectionInitiative,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/initiatives/${id}`, {
    methode: 'PUT',
    corps: { action: 'modifier', ...correction },
  });
}

/** Retirer la date d'une sortie prévue, ou revenir sur une sortie notée vécue. */
export function revenirSurInitiativeServeur(
  coupleId: string,
  id: string,
  action: 'deprogrammer' | 'rouvrir',
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/initiatives/${id}`, {
    methode: 'PUT',
    corps: { action },
  });
}

export function supprimerInitiativeServeur(
  coupleId: string,
  id: string,
): Promise<unknown> {
  return appeler(`/couples/${coupleId}/vie-pratique/initiatives/${id}`, {
    methode: 'DELETE',
  });
}
