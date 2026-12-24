import { useMemo } from 'react';
import type { Partenaire } from '@lonlonbenu/shared';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { useAutre, useMoi } from '@/features/reglages/stores/sessionStore';

export interface Personnes {
  moi: Partenaire;
  autre: Partenaire;
  tous: readonly [Partenaire, Partenaire];
  prenomDe: (id: string | undefined) => string | undefined;
}

/**
 * Les deux personnes, sous leur identité **du serveur**.
 *
 * Celle de `useMoi()` est locale à chaque téléphone, où chacun s'y appelle
 * pareil : enregistrée avec une dépense, elle inversait qui avait payé dès que
 * l'autre ouvrait ses comptes.
 */
export function usePersonnes(): Personnes {
  const moiLocal = useMoi();
  const autreLocal = useAutre();
  const moiId = useSessionServeur((e) => e.partenaireId);
  const duServeur = useSessionServeur((e) => e.partenaires);

  return useMemo(() => {
    const autreServeur = duServeur?.find((p) => p.id !== moiId);
    const moi = { ...moiLocal, id: moiId ?? moiLocal.id };
    const autre = {
      ...autreLocal,
      id: autreServeur?.id ?? autreLocal.id,
      prenom: autreServeur?.prenom || autreLocal.prenom,
    };
    const tous = [moi, autre] as const;
    return {
      moi,
      autre,
      tous,
      prenomDe: (id) => tous.find((p) => p.id === id)?.prenom,
    };
  }, [moiLocal, autreLocal, moiId, duServeur]);
}
