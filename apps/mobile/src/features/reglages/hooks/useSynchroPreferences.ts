import { useEffect } from 'react';
import { lirePreferences } from '@lonlonbenu/shared';
import { envoyerPreferences, lirePreferencesServeur } from '../api/preferences.api';
import { useNotifications } from '../stores/notificationsStore';
import { useMoi } from '../stores/sessionStore';
import { useSessionServeur } from '../stores/sessionServeurStore';

/** Le temps de finir de taper une heure avant de l'envoyer. */
const REPOS_MS = 1200;

/**
 * Porte au serveur les réglages de notification.
 *
 * C'est lui qui décide de pousser ou de se taire : tant que ces réglages
 * restaient sur le téléphone, « jamais » et le silence nocturne n'avaient
 * aucun effet sur ce qui arrivait réellement.
 */
export function useSynchroPreferences(): void {
  const moi = useMoi();
  const connecte = useSessionServeur((e) => e.etat === 'connecte');
  const preferences = useNotifications((e) => e.preferences[moi.id]);

  useEffect(() => {
    if (!connecte) return;

    // Rien de réglé ici — un téléphone neuf, par exemple : on reprend ce que
    // le serveur sait déjà plutôt que de l'écraser par des valeurs d'usine.
    if (!preferences) {
      void lirePreferencesServeur()
        .then((recues) =>
          useNotifications.setState((e) =>
            e.preferences[moi.id]
              ? e
              : { preferences: { ...e.preferences, [moi.id]: recues } },
          ),
        )
        .catch(() => {});
      return;
    }

    // Une heure à moitié saisie n'est pas un réglage.
    const valides = lirePreferences(preferences);
    if (!valides) return;

    const minuterie = setTimeout(() => {
      // Le fuseau du moment, et non celui du réglage : en voyage, « 7 h 30 »
      // veut dire 7 h 30 là où l'on dort.
      const { timeZone: fuseau } = Intl.DateTimeFormat().resolvedOptions();
      void envoyerPreferences({ ...valides, ...(fuseau ? { fuseau } : {}) }).catch(
        () => {
          // Repartira à la prochaine ouverture : la version locale est gardée.
        },
      );
    }, REPOS_MS);
    return () => clearTimeout(minuterie);
  }, [connecte, moi.id, preferences]);
}
