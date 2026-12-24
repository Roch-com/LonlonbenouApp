import { useCallback } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { stockageDiffere } from './stockageDiffere';

/**
 * Ce qu'on est en train d'écrire, gardé d'une ouverture à l'autre.
 *
 * Chiffré sur ce téléphone et jamais envoyé : l'autre n'a aucun moyen de
 * savoir qu'un texte a été commencé. Vidé à la déconnexion et à la séparation.
 */
interface EtatBrouillons {
  textes: Record<string, string>;
  ecrire: (cle: string, texte: string) => void;
  vider: () => void;
}

export const useBrouillons = create<EtatBrouillons>()(
  persist(
    (set) => ({
      textes: {},
      ecrire: (cle, texte) =>
        set((e) => {
          if ((e.textes[cle] ?? '') === texte) return e;
          const textes = { ...e.textes };
          if (texte) textes[cle] = texte;
          else delete textes[cle];
          return { textes };
        }),
      vider: () => set({ textes: {} }),
    }),
    {
      name: 'lonlonbenu.brouillons',
      storage: stockageDiffere<Pick<EtatBrouillons, 'textes'>>(800),
      partialize: (e) => ({ textes: e.textes }),
      // Ce qu'on a tapé avant la fin de la lecture l'emporte sur l'ancien.
      merge: (persiste, courant) => ({
        ...courant,
        textes: {
          ...(persiste as Partial<EtatBrouillons> | undefined)?.textes,
          ...courant.textes,
        },
      }),
    },
  ),
);

/** Oublie tout, à l'écran et sur le disque. */
export function effacerLesBrouillons(): void {
  useBrouillons.getState().vider();
  // Après : l'effacement annule aussi l'écriture que `vider` vient de prévoir.
  useBrouillons.persist.clearStorage();
}

/** Le texte tel qu'il est maintenant, pas celui du dernier rendu. */
export function brouillonActuel(cle: string): string {
  return useBrouillons.getState().textes[cle] ?? '';
}

/**
 * S'emploie comme `useState('')`. Un texte vide efface le brouillon.
 *
 * `cle` nomme le champ **et la personne** (`chat:<partenaireId>`) : deux comptes
 * qui se succèdent sur un téléphone ne doivent pas lire les brouillons l'un de
 * l'autre.
 */
export function useBrouillon(
  cle: string,
): [string, (suite: string | ((actuel: string) => string)) => void] {
  const texte = useBrouillons((e) => e.textes[cle] ?? '');
  const changer = useCallback(
    (suite: string | ((actuel: string) => string)) =>
      useBrouillons
        .getState()
        .ecrire(
          cle,
          typeof suite === 'function' ? suite(brouillonActuel(cle)) : suite,
        ),
    [cle],
  );
  return [texte, changer];
}
