import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';
import { Carte } from './Carte';
import { Texte } from './Texte';

interface Props {
  surtitre: string;
  /** Ce que lit un lecteur d'écran : où mène la carte. */
  etiquette: string;
  onPress: () => void;
  children: ReactNode;
}

/** Carte entière touchable. Le chevron dit qu'elle mène quelque part. */
export function CarteLien({ surtitre, etiquette, onPress, children }: Props) {
  const colors = useCouleurs();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiquette}
      style={({ pressed }) => [styles.cadre, pressed && styles.pressee]}
    >
      <Carte style={styles.cadre}>
        <View style={styles.entete}>
          <Texte variante="surtitre" style={styles.surtitre}>
            {surtitre}
          </Texte>
          <Feather name="chevron-right" size={18} color={colors.texteVoile} />
        </View>
        {children}
      </Carte>
    </Pressable>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  // Dans le carrousel, toutes les cartes prennent la hauteur de la plus haute.
  cadre: { flexGrow: 1 },
  pressee: { opacity: 0.75 },
  entete: { flexDirection: 'row', alignItems: 'center', gap: espacements.xs },
  surtitre: { flex: 1, minWidth: 0 },
}));
