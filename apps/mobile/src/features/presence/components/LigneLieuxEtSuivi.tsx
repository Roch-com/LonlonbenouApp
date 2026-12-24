import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  GroupeReglages,
  LigneReglage,
} from '@/features/reglages/components/LigneReglage';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { suiviActif } from '../services/suiviArrierePlan';
import { memoriserLeCouple } from '../services/tachesPosition';

/**
 * Mène aux lieux et au suivi continu.
 *
 * L'état du suivi se lit ici, sur l'écran Présence et hors du verrou : un
 * partage en cours ne doit jamais se découvrir au fond d'un réglage.
 */
export function LigneLieuxEtSuivi() {
  const router = useRouter();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const [actif, setActif] = useState(false);

  // Les tâches d'arrière-plan n'ont pas accès aux hooks. Déposé ici aussi : la
  // page de réglages peut ne jamais être ouverte alors que le suivi tourne.
  useEffect(() => {
    memoriserLeCouple(coupleId);
  }, [coupleId]);

  useFocusEffect(
    useCallback(() => {
      let vivant = true;
      const relire = () =>
        void suiviActif().then((a) => {
          if (vivant) setActif(a);
        });
      relire();
      // L'autorisation peut être retirée dans les réglages du téléphone.
      const abonnement = AppState.addEventListener('change', (etat) => {
        if (etat === 'active') relire();
      });
      return () => {
        vivant = false;
        abonnement.remove();
      };
    }, []),
  );

  return (
    <GroupeReglages>
      <LigneReglage
        icone={actif ? 'radio' : 'map-pin'}
        libelle="Lieux et suivi"
        {...(actif
          ? { detail: 'Suivi actif, même application fermée' }
          : { valeur: 'Suivi éteint' })}
        // Les types de routes ne se régénèrent qu'au démarrage d'Expo.
        onPress={() => router.push('/presence-reglages' as never)}
      />
    </GroupeReglages>
  );
}
