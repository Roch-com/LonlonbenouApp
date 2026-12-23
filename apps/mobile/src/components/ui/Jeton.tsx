import { Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { rayons } from '@/design/theme';

interface Props {
  emoji?: string;
  icone?: keyof typeof Feather.glyphMap;
  taille?: number;
}

/**
 * Rond de couleur douce qui porte un emoji ou une icône.
 *
 * Un emoji posé nu au début d'une ligne change de largeur d'un signe à l'autre
 * et décale le texte qui le suit : dans un rond de taille fixe, les colonnes
 * s'alignent.
 */
export function Jeton({ emoji, icone, taille = 40 }: Props) {
  const colors = useCouleurs();
  return (
    <View style={[styles.rond, { width: taille, height: taille }]}>
      {icone ? (
        <Feather
          name={icone}
          size={Math.round(taille * 0.45)}
          color={colors.accentFonce}
        />
      ) : (
        <Text
          allowFontScaling={false}
          style={{ fontSize: Math.round(taille * 0.45) }}
        >
          {emoji}
        </Text>
      )}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  rond: {
    borderRadius: rayons.rond,
    backgroundColor: colors.fondNuance,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
}));
