import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';

/**
 * Le couple et la personne, pour écrire. Les sections ne s'affichent qu'une fois
 * les comptes reliés : l'écran a déjà posé la garde.
 */
export function useIdentifiants(): readonly [coupleId: string, moiId: string] {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  return [coupleId ?? '', partenaireId ?? ''];
}
