import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
  const retirer = usePresence((e) => e.retirer);

  if (!coupleId || !partenaireId) return null;

  return (
    <View style={styles.bloc}>
      <View style={styles.entete}>
        <Texte variante="surtitre" style={styles.surtitre}>
          Mon humeur
        </Texte>
        {monHumeur ? (
          <Pressable
            onPress={() => void retirer(coupleId, partenaireId, 'humeur')}
            accessibilityRole="button"
            accessibilityLabel="Retirer mon humeur"
            hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
          >
            <Texte variante="petit">Retirer</Texte>
          </Pressable>
        ) : null}
      </View>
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
  entete: { flexDirection: 'row', alignItems: 'center', gap: espacements.sm },
  surtitre: { flex: 1, minWidth: 0 },
  bloc: { gap: espacements.xs },
  puces: { gap: espacements.xs, paddingRight: espacements.md },
});
