import { Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { useCouleurs } from '@/design/ThemeProvider';

export type TonPicto = 'accent' | 'tendresse' | 'or';
type NomPicto = keyof typeof MaterialCommunityIcons.glyphMap;

/**
 * Le dessin de chaque emoji du catalogue.
 *
 * Les catégories partagées portent un emoji, et il doit y rester : c'est lui
 * qui voyage dans une notification. À l'écran il se remplace, parce que chaque
 * téléphone dessine les siens et qu'aucun ne suit la palette de la marque.
 *
 * Les réactions et les messages gardent les vrais emojis : là, c'est quelqu'un
 * qui les a choisis.
 */
const DESSINS: Record<string, readonly [NomPicto, TonPicto]> = {
  '💬': ['message-text-outline', 'accent'],
  '⏳': ['timer-sand', 'accent'],
  '🤲': ['hand-heart-outline', 'tendresse'],
  '🎁': ['gift-outline', 'or'],
  '🫂': ['account-heart-outline', 'tendresse'],
  '🛒': ['cart-outline', 'accent'],
  '🏠': ['home-outline', 'accent'],
  '🏡': ['home-outline', 'accent'],
  '🚕': ['taxi', 'accent'],
  '🍽': ['silverware-fork-knife', 'tendresse'],
  '💊': ['pill', 'tendresse'],
  '🎯': ['target', 'or'],
  '•': ['dots-horizontal', 'accent'],
  '🎉': ['party-popper', 'or'],
  '🏁': ['flag-checkered', 'accent'],
  '🌱': ['sprout-outline', 'accent'],
  '✨': ['star-four-points-outline', 'or'],
  '📷': ['camera-outline', 'tendresse'],
  '🧭': ['compass-outline', 'accent'],
  '🌤': ['weather-partly-cloudy', 'accent'],
  '💶': ['wallet-outline', 'accent'],
  '🧠': ['head-heart-outline', 'tendresse'],
  '💛': ['heart-outline', 'tendresse'],
  '📌': ['pin-outline', 'accent'],
  '🩺': ['stethoscope', 'accent'],
  '💼': ['briefcase-outline', 'accent'],
  '🗓': ['calendar-blank-outline', 'accent'],
  '🌿': ['leaf', 'accent'],
  '🌙': ['moon-waning-crescent', 'accent'],
  '🌘': ['sleep', 'accent'],
  '🌊': ['waves', 'accent'],
  '🕊': ['feather', 'accent'],
  '🗺': ['map-outline', 'accent'],
  '🌹': ['flower-tulip-outline', 'tendresse'],
  '🌸': ['flower-outline', 'tendresse'],
  '💫': ['head-flash-outline', 'accent'],
  '🫧': ['water-outline', 'accent'],
  '🍫': ['cookie-outline', 'or'],
  '🍷': ['glass-wine', 'tendresse'],
  '🎭': ['drama-masks', 'accent'],
  '🏃': ['run', 'accent'],
  '🕯': ['candle', 'or'],
  '🧳': ['bag-suitcase-outline', 'accent'],
  '☕': ['coffee-outline', 'accent'],
  '🚗': ['car-outline', 'accent'],
  '🏢': ['office-building-outline', 'accent'],
  '✅': ['check-circle-outline', 'accent'],
  '✈': ['airplane', 'accent'],
};

/** Le sélecteur de variante accompagne certains emojis, et pas d'autres. */
const dessinDe = (emoji: string) => DESSINS[emoji.replace(/\uFE0F/g, '')];

export const tonDuPicto = (emoji?: string): TonPicto =>
  (emoji && dessinDe(emoji)?.[1]) || 'accent';

export function couleursDuTon(ton: TonPicto, colors: Theme['colors']) {
  if (ton === 'tendresse')
    return { trait: colors.tendresse, fond: colors.tendresseDouce };
  if (ton === 'or') return { trait: colors.orFonce, fond: colors.orDoux };
  return { trait: colors.accentFonce, fond: colors.fondNuance };
}

interface Props {
  emoji: string;
  taille?: number;
  /** Par défaut, la teinte propre au dessin. */
  couleur?: string;
}

/** L'icône d'une catégorie. Un emoji sans dessin s'affiche tel quel. */
export function Pictogramme({ emoji, taille = 18, couleur }: Props) {
  const colors = useCouleurs();
  const dessin = dessinDe(emoji);

  if (!dessin) {
    return (
      <Text allowFontScaling={false} style={{ fontSize: taille * 0.9 }}>
        {emoji}
      </Text>
    );
  }
  return (
    <MaterialCommunityIcons
      name={dessin[0]}
      size={taille}
      color={couleur ?? couleursDuTon(dessin[1], colors).trait}
    />
  );
}
