/**
 * Supprimer, avec quelques secondes pour se raviser.
 *
 * L'élément quitte l'écran tout de suite, mais **rien ne part au serveur avant
 * la fin du délai**. « Annuler » n'a donc rien à recréer : ni identifiant neuf,
 * ni notification chez l'autre, ni photo perdue.
 *
 * Une seule suppression attend à la fois : la suivante conclut la précédente.
 * Si l'application est tuée pendant le délai, l'élément est toujours là.
 */
import { create } from 'zustand';

export const DELAI_ANNULATION_MS = 6_000;
const DUREE_ECHEC_MS = 6_000;

/** Rendu par une opération que le serveur a transformée : l'élément reste. */
export const ENCORE_LA = Symbol('encore là');

export interface GesteDeSuppression {
  id: string;
  /** Ce qui vient de se passer : « Dépense supprimée ». */
  libelle: string;
  /** Retire l'élément de l'écran, et rend de quoi l'y remettre. */
  masquer: () => () => void;
  /** La suppression elle-même. Absente si tout vit sur ce téléphone. */
  operation?: () => Promise<unknown>;
  /** Relecture, une fois l'issue connue. Son échec est sans conséquence. */
  apres?: () => Promise<unknown>;
}

interface EtatSuppression {
  proposee?: { id: string; libelle: string } | undefined;
  /** L'erreur de la dernière suppression, tant qu'elle est à l'écran. */
  echec?: unknown;
}

export const useSuppression = create<EtatSuppression>()(() => ({}));

interface EnAttente {
  geste: GesteDeSuppression;
  retablir: () => void;
  minuterie: ReturnType<typeof setTimeout>;
}

let enAttente: EnAttente | undefined;
/** Les suppressions parties : une déconnexion doit pouvoir les attendre. */
let enVol: Promise<void> = Promise.resolve();
let minuterieEchec: ReturnType<typeof setTimeout> | undefined;
let epoque = 0;

/**
 * Ce qu'une relecture ne doit pas ramener à l'écran.
 *
 * Un identifiant supprimé y reste : une lecture partie avant la suppression
 * peut revenir après elle.
 */
const masques = new Set<string>();

/** Retire d'une liste venue du serveur ce qui est en cours de suppression. */
export function sansMasques<T extends { id: string }>(liste: readonly T[]): T[] {
  return liste.filter((e) => !masques.has(e.id));
}

/**
 * Les masques posés sous un préfixe, sans lui. Pour ce qui se supprime à
 * l'intérieur d'un élément : une seule date d'un événement qui revient.
 */
export function masquesSous(prefixe: string): string[] {
  return [...masques]
    .filter((cle) => cle.startsWith(prefixe))
    .map((cle) => cle.slice(prefixe.length));
}

/** Sort un élément d'une liste, et sait l'y remettre à sa place. */
export function detacher<T extends { id: string }>(
  liste: readonly T[],
  id: string,
) {
  const rang = liste.findIndex((e) => e.id === id);
  const element = liste[rang];
  return {
    reste: liste.filter((e) => e.id !== id),
    remettre: (actuelle: readonly T[]): T[] =>
      !element || actuelle.some((e) => e.id === id)
        ? [...actuelle]
        : [...actuelle.slice(0, rang), element, ...actuelle.slice(rang)],
  };
}

function reprendreLAttente(): EnAttente | undefined {
  const attente = enAttente;
  enAttente = undefined;
  if (attente) clearTimeout(attente.minuterie);
  useSuppression.setState({ proposee: undefined });
  return attente;
}

/** Toujours vrai : la feuille qui l'a demandé peut se fermer. */
export function supprimerAvecRetour(geste: GesteDeSuppression): boolean {
  if (masques.has(geste.id)) return true;
  void conclure();
  masques.add(geste.id);
  enAttente = {
    geste,
    retablir: geste.masquer(),
    minuterie: setTimeout(() => void conclure(), DELAI_ANNULATION_MS),
  };
  clearTimeout(minuterieEchec);
  useSuppression.setState({
    proposee: { id: geste.id, libelle: geste.libelle },
    echec: undefined,
  });
  return true;
}

export function annulerLaSuppression(): void {
  const attente = reprendreLAttente();
  if (!attente) return;
  masques.delete(attente.geste.id);
  attente.retablir();
  // L'autre a pu le modifier entre-temps.
  void attente.geste.apres?.().catch(() => undefined);
}

async function executer({ geste, retablir }: EnAttente): Promise<void> {
  const depart = epoque;
  try {
    const issue = await geste.operation?.();
    if (issue === ENCORE_LA) masques.delete(geste.id);
  } catch (erreur) {
    // Déjà supprimé par l'autre : c'est ce qu'on voulait.
    if ((erreur as { genre?: string } | undefined)?.genre !== 'introuvable') {
      if (depart !== epoque) return;
      masques.delete(geste.id);
      retablir();
      useSuppression.setState({ echec: erreur });
      clearTimeout(minuterieEchec);
      minuterieEchec = setTimeout(
        () => useSuppression.setState({ echec: undefined }),
        DUREE_ECHEC_MS,
      );
      return;
    }
  }
  if (depart === epoque) await geste.apres?.().catch(() => undefined);
}

/**
 * Supprime sans attendre la fin du délai. Ne lève jamais.
 *
 * Appelé quand le délai s'achève, quand l'application passe en arrière-plan et
 * avant une déconnexion : au-delà, plus personne ne pourrait le faire.
 */
export function conclure(): Promise<void> {
  const attente = reprendreLAttente();
  if (attente) enVol = enVol.then(() => executer(attente));
  return enVol;
}

/** Oublie tout, sans rien supprimer ni rétablir : ce téléphone se vide. */
export function abandonnerLesSuppressions(): void {
  epoque += 1;
  reprendreLAttente();
  masques.clear();
  clearTimeout(minuterieEchec);
  useSuppression.setState({ echec: undefined });
}
