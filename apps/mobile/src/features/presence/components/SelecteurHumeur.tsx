import { ScrollView, StyleSheet, View } from 'react-native';
import { HUMEURS } from '@lonlonbenu/shared';
import { Puce, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { usePresenceLisible } from '../hooks/useLecturesDechiffrees';
import { usePresence } from '../stores/presenceStore';

/** Humeur du jour — P0 du chat. Déclarative, jamais déduite ni notée. */
export function SelecteurHumeur() {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const { monHumeur } = usePresenceLisible();
  const definirHumeur = usePresence((e) => e.definirHumeur);

  if (!coupleId || !partenaireId) return null;

  return (
    <View style={styles.bloc}>
      <Texte variante="surtitre">Mon humeur</Texte>
      {/* Une rangée qui défile : repliées, les humeurs prenaient le premier
          tiers de la conversation. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.puces}
      >
        {HUMEURS.map((h) => (
          <Puce
            key={h.code}
            libelle={h.libelle}
            emoji={h.emoji}
            active={monHumeur?.code === h.code}
            onPress={() =>
              void definirHumeur(coupleId, partenaireId, h.code, monHumeur?.mot)
            }
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: espacements.xs },
  puces: { gap: espacements.xs, paddingRight: espacements.md },
});
