import type { PersistStorage, StorageValue } from 'zustand/middleware';

const espaces = new Set<() => Promise<void>>();

/**
 * Écrit tout de suite ce qui attendait. À appeler avant que l'application ne
 * s'endorme ou ne redémarre.
 */
export async function ecrireCeQuiAttend(): Promise<void> {
  await Promise.all([...espaces].map((ecrire) => ecrire()));
}

/**
 * Écritures groupées, et seulement quand quelque chose a changé.
 *
 * `persist` réécrit tout l'espace à **chaque** changement d'état, y compris un
 * simple « chargement en cours ». Pour la conversation, cela sérialisait et
 * chiffrait l'historique entier, notes vocales comprises, quatre ou cinq fois
 * par ouverture — sur le fil qui dessine l'écran.
 *
 * Une fermeture brutale peut perdre la dernière seconde ; un passage en
 * arrière-plan, non (`ecrireCeQuiAttend`).
 */
export function stockageMesure<S extends object>(
  base: PersistStorage<S>,
  delaiMs = 1500,
): PersistStorage<S> {
  let dernier: S | undefined;
  let enAttente: { nom: string; valeur: StorageValue<S> } | undefined;
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  /** Les écritures se suivent : la plus ancienne ne doit pas finir la dernière. */
  let enCours: Promise<unknown> = Promise.resolve();

  const pareil = (a: S, b: S) => {
    const cles = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof S>;
    for (const cle of cles) if (a[cle] !== b[cle]) return false;
    return true;
  };

  const ecrire = async (): Promise<void> => {
    clearTimeout(minuterie);
    minuterie = undefined;
    const aEcrire = enAttente;
    enAttente = undefined;
    if (aEcrire) {
      enCours = enCours
        .then(() => base.setItem(aEcrire.nom, aEcrire.valeur))
        // On réessaiera au prochain changement.
        .catch(() => {
          dernier = undefined;
        });
    }
    await enCours;
  };
  espaces.add(ecrire);

  return {
    getItem: async (nom) => {
      const lu = await base.getItem(nom);
      // Relu tel quel : inutile de le réécrire aussitôt.
      if (lu && !enAttente) dernier = lu.state;
      return lu;
    },

    setItem: (nom, valeur) => {
      if (dernier && pareil(dernier, valeur.state)) return;
      dernier = valeur.state;
      enAttente = { nom, valeur };
      minuterie ??= setTimeout(() => void ecrire(), delaiMs);
    },

    removeItem: (nom) => {
      // Sans quoi une écriture en attente ferait réapparaître ce qu'on efface.
      clearTimeout(minuterie);
      minuterie = undefined;
      enAttente = undefined;
      dernier = undefined;
      const efface = enCours.then(() => base.removeItem(nom));
      enCours = efface.catch(() => undefined);
      return efface;
    },
  };
}
