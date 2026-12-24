import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Texte } from '@/components/ui';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';

/** Trois au plus : la limite est tenue par `lireAnnonceVersion`. */
export function ListeNouveautes({ nouveautes }: { nouveautes: readonly string[] }) {
  const colors = useCouleurs();
  if (nouveautes.length === 0) return null;

  return (
    <View style={styles.liste}>
      {nouveautes.map((nouveaute, rang) => (
        <View key={rang} style={styles.ligne}>
          <Feather name="check" size={18} color={colors.accent} />
          <Texte variante="corps" style={styles.texte}>
            {nouveaute}
          </Texte>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  liste: { gap: espacements.sm },
  ligne: { flexDirection: 'row', gap: espacements.sm, alignItems: 'flex-start' },
  texte: { flex: 1, minWidth: 0 },
});
