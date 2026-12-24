/**
 * Le nom sous lequel ce téléphone apparaît dans « Appareils connectés ».
 *
 * Android rend la marque et le modèle, iOS le nom de l'appareil. Rien ne le
 * montre à l'autre : le serveur ne le rend qu'à son titulaire.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';

export function nomAppareil(): string | undefined {
  if (Platform.OS !== 'android') return Constants.deviceName;
  const { Brand: marque, Model: modele } = Platform.constants;
  if (!marque || modele.toLowerCase().startsWith(marque.toLowerCase())) {
    return modele;
  }
  return `${marque.charAt(0).toUpperCase()}${marque.slice(1)} ${modele}`;
}
