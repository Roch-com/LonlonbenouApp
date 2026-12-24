import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { Carte, Jeton, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements, rayons } from '@/design/theme';

interface Props {
  icone?: ComponentProps<typeof Jeton>['icone'];
  libelle: string;
  /** L'état actuel, à droite. Court : un mot ou deux. */
  valeur?: string;
  /** Sous le libellé, pour ce qui ne tient pas à droite. */
  detail?: string;
  onPress: () => void;
  grave?: boolean;
  enCours?: boolean;
}

/** Une ligne de « Mon compte » : ce que c'est, où ça en est, et on y va. */
export function LigneReglage({
  icone,
  libelle,
  valeur,
  detail,
  onPress,
  grave,
  enCours,
}: Props) {
  const colors = useCouleurs();
  return (
    <Pressable
      onPress={onPress}
      disabled={enCours}
      accessibilityRole="button"
      accessibilityState={{ busy: !!enCours }}
      accessibilityLabel={[libelle, detail, valeur].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.ligne, pressed && styles.pressee]}
    >
      {icone ? <Jeton icone={icone} ton={grave ? 'tendresse' : 'accent'} /> : null}
      <View style={styles.textes}>
        <Texte
          variante="corps"
          numberOfLines={2}
          style={grave ? { color: colors.urgence } : undefined}
        >
          {libelle}
        </Texte>
        {detail ? (
          <Texte variante="meta" numberOfLines={2}>
            {detail}
          </Texte>
        ) : null}
      </View>
      {valeur ? (
        <Texte variante="meta" numberOfLines={1} style={styles.valeur}>
          {valeur}
        </Texte>
      ) : null}
      {enCours ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : (
        <Feather name="chevron-right" size={18} color={colors.texteVoile} />
      )}
    </Pressable>
  );
}

/** Un groupe de lignes, sous son titre. */
export function GroupeReglages({
  titre,
  children,
}: {
  titre?: string;
  children: ReactNode;
}) {
  return (
    <Carte compacte>
      {titre ? (
        <Texte variante="surtitre" accessibilityRole="header" style={styles.titre}>
          {titre}
        </Texte>
      ) : null}
      {children}
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
    paddingVertical: espacements.sm,
    paddingHorizontal: espacements.xs,
    borderRadius: rayons.md,
    minHeight: 56,
  },
  pressee: { backgroundColor: colors.effleurement },
  textes: { flex: 1, minWidth: 0, gap: 1 },
  valeur: { flexShrink: 0, maxWidth: '42%' },
  titre: { paddingHorizontal: espacements.xs, marginBottom: espacements.xxs },
}));
