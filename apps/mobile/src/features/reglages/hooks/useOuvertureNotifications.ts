import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { usePathname, useRouter } from 'expo-router';
import { cheminPour } from '@lonlonbenu/shared';
import { useServeurFaitAutorite } from '../stores/sessionServeurStore';
import {
  noterLeChemin,
  preparerLesCanaux,
  rangerLesNotifications,
  rubriqueDe,
} from '../services/affichagePush';

/** Dernière réponse traitée : le système la rend de nouveau au redémarrage. */
let traitee: string | undefined;

/**
 * Toucher une notification ouvre l'écran concerné, et revenir dans l'app vide
 * le volet. À monter sous les gardes : avant le déverrouillage, naviguer
 * reviendrait à contourner le verrou.
 */
export function useOuvertureNotifications(): void {
  const router = useRouter();
  const chemin = usePathname();
  const pret = useServeurFaitAutorite();

  useEffect(() => noterLeChemin(chemin), [chemin]);

  useEffect(() => {
    void preparerLesCanaux();
    void rangerLesNotifications();
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') void rangerLesNotifications();
    });
    return () => abonnement.remove();
  }, []);

  useEffect(() => {
    if (!pret) return;

    const ouvrir = (reponse: Notifications.NotificationResponse | null) => {
      const id = reponse?.notification.request.identifier;
      if (!reponse || !id || id === traitee) return;
      traitee = id;
      router.navigate(cheminPour(rubriqueDe(reponse.notification)) as never);
      Notifications.clearLastNotificationResponse();
    };

    // Celle qui a lancé l'application, puis celles touchées ensuite.
    ouvrir(Notifications.getLastNotificationResponse());
    const abonnement =
      Notifications.addNotificationResponseReceivedListener(ouvrir);
    return () => abonnement.remove();
  }, [pret, router]);
}
