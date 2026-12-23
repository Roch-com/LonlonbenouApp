import type { PreferencesNotifications } from '@lonlonbenu/shared';
import { appeler } from '@/lib/api/client';

export async function lirePreferencesServeur(): Promise<PreferencesNotifications> {
  const { preferences } = await appeler<{ preferences: PreferencesNotifications }>(
    '/notifications/preferences',
  );
  return preferences;
}

export async function envoyerPreferences(
  preferences: PreferencesNotifications,
): Promise<void> {
  await appeler('/notifications/preferences', {
    methode: 'PUT',
    corps: preferences,
  });
}
