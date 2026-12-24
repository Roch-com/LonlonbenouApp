/**
 * Surcouche de `app.json`, pour ce qui ne peut pas y être écrit en dur.
 *
 * La clé Google Maps est embarquée dans l'APK — c'est inévitable, une carte
 * s'affiche depuis l'appareil — mais elle n'a rien à faire dans un dépôt.
 * Elle arrive donc par variable d'environnement, définie comme secret EAS.
 *
 * Ce type de clé se protège par **restriction**, pas par confidentialité :
 * dans la console Google Cloud, on la limite au nom de paquet
 * `com.lonlonbenu.app` et à l'empreinte SHA-1 du certificat de signature.
 * Ainsi extraite de l'APK, elle ne sert à personne d'autre.
 *
 * Sans clé, la configuration reste inchangée : l'application se construit et
 * fonctionne, seule la carte affiche une grille vide. C'est ce qui permet de
 * développer sans compte Google, et de ne pas bloquer un build sur un réglage
 * administratif.
 */
const { withGradleProperties } = require('expo/config-plugins');

/**
 * Le poids de l'APK, sans rien retirer à l'application.
 *
 * L'APK 0.5.0 pesait 174 Mo : le code natif y figurait quatre fois, une par
 * famille de processeurs, et sans compression. Deux de ces familles (`x86` et
 * `x86_64`, 75 Mo) ne servent qu'aux émulateurs. On garde les deux familles
 * des téléphones, `armeabi-v7a` comprise : des appareils d'entrée de gamme
 * encore en usage n'acceptent qu'elle.
 *
 * Le profil de développement garde tout, pour l'émulateur. R8 n'est pas activé
 * ici : il allégerait encore, mais peut retirer du code appelé par son nom
 * (appels, cartes, notifications) sans que la construction le signale.
 */
const PROPRIETES = {
  reactNativeArchitectures: 'armeabi-v7a,arm64-v8a',
  'expo.useLegacyPackaging': 'true',
};

const alleger = (config) =>
  withGradleProperties(config, (c) => {
    c.modResults = [
      ...c.modResults.filter(
        (p) => !(p.type === 'property' && p.key in PROPRIETES),
      ),
      ...Object.entries(PROPRIETES).map(([key, value]) => ({
        type: 'property',
        key,
        value,
      })),
    ];
    return c;
  });

module.exports = ({ config: base }) => {
  const config =
    process.env.EXPO_PUBLIC_ENV === 'development' ? base : alleger(base);
  const cle = process.env.GOOGLE_MAPS_ANDROID_KEY;
  if (!cle) return config;

  return {
    ...config,
    android: {
      ...config.android,
      config: {
        ...config.android?.config,
        googleMaps: { apiKey: cle },
      },
    },
  };
};
