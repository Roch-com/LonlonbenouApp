import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { Texte } from '@/components/ui';
import { useCouleurs } from '@/design/ThemeProvider';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { chrome, espacements, ombres, polices, rayons } from '@/design/theme';

interface Props {
  onRedemarrer: () => void;
  onFermer: () => void;
}

/** « Mise à jour prête · Redémarrer », posé juste au-dessus des onglets. */
export function BandeauMiseAJour({ onRedemarrer, onFermer }: Props) {
  const colors = useCouleurs();
  const marges = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bandeau,
        { bottom: chrome.barreOnglets + marges.bottom + espacements.sm },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Texte variante="petit" numberOfLines={2} style={styles.texte}>
        Mise à jour prête
      </Texte>
      <Pressable
        onPress={onRedemarrer}
        accessibilityRole="button"
        accessibilityLabel="Redémarrer pour appliquer la mise à jour"
        style={({ pressed }) => [styles.action, pressed && styles.pressee]}
      >
        <Texte variante="petit" style={styles.actionTexte}>
          Redémarrer
        </Texte>
      </Pressable>
      <Pressable
        onPress={onFermer}
        accessibilityRole="button"
        accessibilityLabel="Fermer, la mise à jour s’appliquera au prochain lancement"
        style={({ pressed }) => [styles.fermeture, pressed && styles.pressee]}
      >
        <Feather name="x" size={18} color={colors.texteDoux} />
      </Pressable>
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bandeau: {
    position: 'absolute' as const,
    left: espacements.md,
    right: espacements.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: espacements.md,
    borderRadius: rayons.lg,
    borderWidth: 1,
    borderColor: colors.bordure,
    backgroundColor: colors.fondEleve,
    ...ombres.flottant,
  },
  texte: { flex: 1, minWidth: 0, color: colors.texte },
  action: {
    minHeight: chrome.toucheMin,
    justifyContent: 'center',
    paddingHorizontal: espacements.sm,
  },
  actionTexte: { color: colors.accentFonce, fontFamily: polices.corpsFort },
  fermeture: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressee: { opacity: 0.6 },
}));
