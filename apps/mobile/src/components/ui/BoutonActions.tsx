import { Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, rayons } from '@/design/theme';

interface Props {
  /** Le nom de l'élément, pour les lecteurs d'écran. */
  de: string;
  onPress: () => void;
}

/**
 * Ouvre la feuille d'actions d'une carte qu'on ne peut pas toucher entière :
 * elle se déplie déjà, ou porte ses propres boutons.
 */
export function BoutonActions({ de, onPress }: Props) {
  const colors = useCouleurs();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Actions : ${de}`}
      style={({ pressed }) => [styles.bouton, pressed && styles.pressee]}
    >
      <Feather name="more-horizontal" size={20} color={colors.texteDoux} />
    </Pressable>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bouton: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    // Le point d'appui déborde dans la marge de la carte, pas l'icône.
    marginVertical: -espacements.xs,
    marginRight: -espacements.sm,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressee: { backgroundColor: colors.effleurement },
}));
