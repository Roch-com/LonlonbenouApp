import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LigneContenu } from '@/components/ui';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements } from '@/design/theme';

type Props = Omit<ComponentProps<typeof LigneContenu>, 'onRetirer' | 'verbe'> & {
  onOuvrir: () => void;
};

/** Une ligne de liste qui ouvre sa fiche. Tout s'y fait : corriger, supprimer. */
export function Entree({ onOuvrir, ...ligne }: Props) {
  const colors = useCouleurs();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[ligne.titre, ligne.valeur, ligne.detail]
        .filter(Boolean)
        .join(', ')}
      onPress={onOuvrir}
      style={({ pressed }) => [styles.rangee, pressed && styles.pressee]}
    >
      <View style={styles.contenu}>
        <LigneContenu {...ligne} />
      </View>
      <Feather name="chevron-right" size={18} color={colors.texteVoile} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xs,
    minHeight: chrome.toucheMin,
  },
  contenu: { flex: 1, minWidth: 0 },
  pressee: { opacity: 0.6 },
});
