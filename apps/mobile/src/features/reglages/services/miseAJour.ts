/**
 * Pôle ⑥ — ce que le téléphone sait faire d'une mise à jour.
 *
 * Seul fichier, avec le crochet `useMiseAJour`, à parler à expo-updates.
 */
import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import {
  estLienDeMiseAJour,
  estVersionValide,
  type PlateformeApp,
} from '@lonlonbenu/shared';
import { ecrireCeQuiAttend } from '@/lib/stockageMesure';
import { useAppels } from '@/features/presence/stores/appelStore';

export const plateforme: PlateformeApp = Platform.OS === 'ios' ? 'ios' : 'android';

/** Faux en développement et sur le web : tout se tait. */
export const misesAJourActives =
  Updates.isEnabled && !__DEV__ && Platform.OS !== 'web';

/**
 * La version du binaire. `runtimeVersion` d'abord : il vient de l'application
 * installée (politique `appVersion`), là où `expoConfig` vient du JavaScript.
 */
export const versionInstallee: string = estVersionValide(Updates.runtimeVersion)
  ? Updates.runtimeVersion
  : (Constants.expoConfig?.version ?? '');

/** Cherche une mise à jour mineure et la télécharge. Rend vrai si elle est prête. */
export async function telechargerLaMineure(): Promise<boolean> {
  const trouve = await Updates.checkForUpdateAsync();
  if (!trouve.isAvailable && !trouve.isRollBackToEmbedded) return false;
  const recu = await Updates.fetchUpdateAsync();
  return recu.isNew || recu.isRollBackToEmbedded;
}

export type ResultatRedemarrage = 'lance' | 'en_appel' | 'echec';

export async function redemarrer(): Promise<ResultatRedemarrage> {
  // Relu ici, et pas seulement à l'affichage : un appel peut arriver entre
  // l'ouverture de la confirmation et le toucher.
  if (useAppels.getState().appel) return 'en_appel';
  try {
    // Un texte tapé à l'instant n'est peut-être pas encore sur disque.
    await ecrireCeQuiAttend();
    await Updates.reloadAsync();
    return 'lance';
  } catch {
    return 'echec';
  }
}

export async function ouvrirLeTelechargement(lien: string): Promise<boolean> {
  if (!estLienDeMiseAJour(lien, plateforme)) return false;
  try {
    await Linking.openURL(lien);
    return true;
  } catch {
    return false;
  }
}
