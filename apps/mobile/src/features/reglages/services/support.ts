/**
 * Adresse de support, insérée à l'empaquetage. Absente, la ligne « Nous
 * écrire » disparaît : mieux vaut pas de porte qu'une porte sur rien.
 *
 * Une mise à jour à distance la lit dans les variables EAS, pas dans `eas.json`.
 */
import { Linking } from 'react-native';
import { versionInstallee } from './miseAJour';

export const COURRIEL_SUPPORT =
  process.env['EXPO_PUBLIC_COURRIEL_SUPPORT']?.trim() || undefined;

/** Rend faux si ce téléphone n'a pas d'application de courriel. */
export async function ecrireAuSupport(): Promise<boolean> {
  if (!COURRIEL_SUPPORT) return false;
  const sujet = encodeURIComponent(`LONLONBENU ${versionInstallee}`);
  try {
    await Linking.openURL(`mailto:${COURRIEL_SUPPORT}?subject=${sujet}`);
    return true;
  } catch {
    return false;
  }
}
