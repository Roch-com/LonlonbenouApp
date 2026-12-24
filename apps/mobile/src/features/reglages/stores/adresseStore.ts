import { create } from 'zustand';
import { lireMonAdresse } from '../api/gestionCompte.api';
import { useSessionServeur } from './sessionServeurStore';

interface EtatAdresse {
  courriel?: string;
  /** À qui elle est : un autre compte sur ce téléphone ne doit pas la voir. */
  titulaire?: string;
  charger: () => Promise<void>;
  definir: (courriel: string) => void;
}

/** L'adresse du compte, en mémoire seulement. */
const useStore = create<EtatAdresse>()((set, get) => ({
  async charger() {
    const titulaire = useSessionServeur.getState().partenaireId;
    if (!titulaire || (get().courriel && get().titulaire === titulaire)) return;
    try {
      set({ courriel: await lireMonAdresse(), titulaire });
    } catch {
      // La ligne reste sans valeur ; la page, elle, dira ce qui ne va pas.
    }
  },
  definir: (courriel) =>
    set({ courriel, titulaire: useSessionServeur.getState().partenaireId }),
}));

export function useMonAdresse(): string | undefined {
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  return useStore((e) => (e.titulaire === partenaireId ? e.courriel : undefined));
}

export const { charger: chargerMonAdresse, definir: definirMonAdresse } =
  useStore.getState();
