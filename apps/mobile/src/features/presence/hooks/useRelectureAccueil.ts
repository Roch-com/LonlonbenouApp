import { useCallback } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useConfidences } from '@/features/croissance/stores/confidencesStore';
import {
  useServeurFaitAutorite,
  useSessionServeur,
} from '@/features/reglages/stores/sessionServeurStore';
import { usePartagesServeur } from '@/features/reglages/stores/partagesServeurStore';
import { useViePratique } from '@/features/vie-pratique/stores/viePratiqueStore';
import { useChat } from '../stores/chatStore';

/** Jamais plus d'une relecture par intervalle : la base doit pouvoir dormir. */
const INTERVALLE_MS = 120_000;
let derniere = { couple: '', le: 0 };

/**
 * Relit ce que l'accueil annonce, quand on le regarde.
 *
 * Messages, confidences, agenda et partages ne se chargeaient qu'à l'ouverture de leur
 * propre écran : l'accueil affichait donc l'état de la dernière visite.
 */
export function useRelectureAccueil(): void {
  const connecte = useServeurFaitAutorite();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);

  useFocusEffect(
    useCallback(() => {
      if (!connecte || !coupleId || !partenaireId) return;

      const relire = () => {
        const maintenant = Date.now();
        const cle = `${coupleId}/${partenaireId}`;
        if (derniere.couple === cle && maintenant - derniere.le < INTERVALLE_MS) {
          return;
        }
        derniere = { couple: cle, le: maintenant };
        void useChat.getState().charger(coupleId, partenaireId);
        void useConfidences.getState().charger(coupleId, partenaireId);
        void useViePratique.getState().charger(coupleId, partenaireId);
        void usePartagesServeur.getState().charger(coupleId);
      };

      relire();
      const abonnement = AppState.addEventListener('change', (etat) => {
        if (etat === 'active') relire();
      });
      return () => abonnement.remove();
    }, [connecte, coupleId, partenaireId]),
  );
}
