import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';
import { useHydratation } from '@/lib/useHydratation';
import { ecouterLeCanal } from '@/features/presence/services/signalisation';
import { useChat } from '@/features/presence/stores/chatStore';
import { repartirDeZero, viderCeTelephone } from '../services/dissociation';
import {
  afficherLesPortraits,
  quandLesComptesSontSepares,
  useProfil,
} from '../stores/profilStore';
import { useSession } from '../stores/sessionStore';
import { useSessionServeur } from '../stores/sessionServeurStore';

/**
 * Tient les deux profils à jour, sans rien afficher.
 *
 * Sous le verrou, à côté de la couche d'appel : c'est elle qui réclame les clés
 * et ouvre le canal dont on se sert ici.
 */
export function SynchroProfil() {
  const pret = useHydratation(useProfil);
  const connecte = useSessionServeur((e) => e.etat === 'connecte');
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const partenaires = useSessionServeur((e) => e.partenaires);
  const clePubliqueAutre = useChat((e) => e.cles?.autre);
  const moiId = useSession((e) => e.moiId);

  useEffect(() => {
    if (pret) void useProfil.getState().reprendreLeChoix();
  }, [pret]);

  // Séparés depuis l'autre téléphone : celui-ci ne garde rien non plus.
  useEffect(
    () =>
      quandLesComptesSontSepares(() => {
        void viderCeTelephone({ garderLeVerrou: true }).then(() => {
          Alert.alert(
            'Vos comptes ont été séparés',
            'Les accès sont coupés des deux côtés, et ce téléphone a été vidé.',
            [{ text: 'Fermer', onPress: repartirDeZero }],
            { cancelable: false },
          );
        });
      }),
    [],
  );

  // Relié, ou clé enfin échangée : ce qui attendait peut partir.
  useEffect(() => {
    if (pret && connecte) void useProfil.getState().synchroniser();
  }, [pret, connecte, coupleId, partenaireId, clePubliqueAutre]);

  useEffect(afficherLesPortraits, [moiId, partenaireId, partenaires]);

  useEffect(() => {
    if (!pret) return;
    const desabonner = ecouterLeCanal((message) => {
      if (message.sorte === 'profil') {
        void useProfil.getState().synchroniser({ force: true });
      }
    });
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') void useProfil.getState().synchroniser();
    });
    return () => {
      desabonner();
      abonnement.remove();
    };
  }, [pret]);

  return null;
}
