/**
 * Pôle ⑥ — recherche des mises à jour.
 *
 * Deux sources, cherchées ensemble : expo-updates pour une mise à jour
 * mineure, le serveur pour un nouveau binaire.
 *
 * L'annonce est gardée sur disque : sans elle, rouvrir l'application dans
 * l'heure contournerait une version minimale.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  DELAI_ENTRE_RECHERCHES_MS,
  deciderMiseAJour,
  delaiEcoule,
  type AnnonceVersion,
  type DecisionMiseAJour,
} from '@lonlonbenu/shared';
import { stockage } from '@/lib/stockage';
import { ErreurApi } from '@/lib/api/erreurs';
import { volUnique } from '@/lib/api/volUnique';
import { lireLAnnonce } from '../api/version.api';
import {
  misesAJourActives,
  plateforme,
  telechargerLaMineure,
  versionInstallee,
} from '../services/miseAJour';

export type ResultatRecherche = 'reussie' | 'hors_ligne' | 'echec';

/** Une exigence posée par erreur doit se lever vite, pas une heure après. */
const DELAI_SOUS_EXIGENCE_MS = 60_000;

interface EtatMiseAJour {
  annonce?: AnnonceVersion;
  derniereTentative?: string;
  /** Dernière recherche aboutie : la seule date montrée. */
  derniereVerification?: string;
  reporteeLe?: string;
  enRecherche: boolean;
  /** Mise à jour dont le bandeau a été fermé. Oublié au lancement suivant. */
  bandeauTu?: string;

  rechercher: () => Promise<ResultatRecherche>;
  /** À l'ouverture et au retour : au plus une fois par heure. */
  rechercherSiBesoin: () => void;
  reporter: () => void;
  taireLeBandeau: (id: string) => void;
}

export function decisionActuelle(
  etat: Pick<EtatMiseAJour, 'annonce' | 'reporteeLe'>,
): DecisionMiseAJour {
  if (!misesAJourActives) return { sorte: 'rien' };
  return deciderMiseAJour({
    installee: versionInstallee,
    ...(etat.annonce ? { annonce: etat.annonce } : {}),
    ...(etat.reporteeLe ? { reporteeLe: etat.reporteeLe } : {}),
    plateforme,
    maintenant: new Date(),
  });
}

export const useMisesAJour = create<EtatMiseAJour>()(
  persist(
    (set, get) => {
      const lancer = volUnique(async (): Promise<ResultatRecherche> => {
        set({ enRecherche: true, derniereTentative: new Date().toISOString() });
        const [mineure, majeure] = await Promise.allSettled([
          telechargerLaMineure(),
          lireLAnnonce(),
        ]);

        if (majeure.status === 'fulfilled') set({ annonce: majeure.value });
        set({ enRecherche: false });

        if (majeure.status === 'fulfilled' && mineure.status === 'fulfilled') {
          set({ derniereVerification: new Date().toISOString() });
          return 'reussie';
        }
        return majeure.status === 'rejected' &&
          majeure.reason instanceof ErreurApi &&
          majeure.reason.genre === 'hors_ligne'
          ? 'hors_ligne'
          : 'echec';
      });

      return {
        enRecherche: false,

        async rechercher() {
          return misesAJourActives ? lancer() : 'echec';
        },

        rechercherSiBesoin() {
          if (!misesAJourActives) return;
          const delai =
            decisionActuelle(get()).sorte === 'exiger'
              ? DELAI_SOUS_EXIGENCE_MS
              : DELAI_ENTRE_RECHERCHES_MS;
          if (delaiEcoule(get().derniereTentative, new Date(), delai)) {
            void lancer();
          }
        },

        reporter: () => set({ reporteeLe: new Date().toISOString() }),
        taireLeBandeau: (id) => set({ bandeauTu: id }),
      };
    },
    {
      name: 'lonlonbenu.mises-a-jour',
      storage: stockage,
      partialize: (e) => ({
        annonce: e.annonce,
        derniereTentative: e.derniereTentative,
        derniereVerification: e.derniereVerification,
        reporteeLe: e.reporteeLe,
      }),
    },
  ),
);
