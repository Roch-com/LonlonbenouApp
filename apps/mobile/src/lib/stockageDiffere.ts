import { AppState } from 'react-native';
import type { PersistStorage } from 'zustand/middleware';
import { stockage } from './stockage';
import { ecrireCeQuiAttend, stockageMesure } from './stockageMesure';

// En arrière-plan, le système peut fermer l'application sans prévenir.
AppState.addEventListener('change', (etat) => {
  if (etat !== 'active') void ecrireCeQuiAttend();
});

/** Le stockage chiffré des stores, écrit par lots. */
export function stockageDiffere<S extends object>(
  delaiMs?: number,
): PersistStorage<S> {
  return stockageMesure(stockage as PersistStorage<S>, delaiMs);
}
