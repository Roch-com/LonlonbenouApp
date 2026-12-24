import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { STATUTS, type CodeStatut } from '@lonlonbenu/shared';
import { Carte, Puce, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { usePresenceLisible } from '../hooks/useLecturesDechiffrees';
import { usePresence } from '../stores/presenceStore';

/**
 * Statuts manuels — P0 du module Carte & Présence, sans géolocalisation.
 *
 * Le composant porte **sa propre carte**. Auparavant l'écran d'accueil
 * l'enveloppait, si bien qu'un couple non encore relié — où ce sélecteur ne
 * rend rien — voyait une carte parfaitement vide au milieu de son accueil.
 */
export function SelecteurStatut() {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const { mien } = usePresenceLisible();
  const definirStatut = usePresence((e) => e.definirStatut);
  const retirer = usePresence((e) => e.retirer);
  // Une humeur seule crée aussi une ligne : elle ne vaut pas un statut.
  const sansStatut = usePresence((e) => e.vue?.mien?.sansStatut ?? false);
  const code = sansStatut ? undefined : mien?.code;

  if (!coupleId || !partenaireId) return null;

  return (
    <Carte compacte>
      <View style={styles.bloc}>
        <View style={styles.entete}>
          <Texte variante="surtitre" style={styles.surtitre}>
            Mon statut
          </Texte>
          {code ? (
            <Pressable
              onPress={() => void retirer(coupleId, partenaireId, 'statut')}
              accessibilityRole="button"
              accessibilityLabel="Retirer mon statut"
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
            >
              <Texte variante="petit">Retirer</Texte>
            </Pressable>
          ) : null}
        </View>
        {/* Une rangée qui défile plutôt qu'un pavé de pastilles : repliées sur
            quatre lignes, elles pesaient plus lourd à l'écran que la carte de
            l'autre, juste au-dessus. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.puces}
        >
          {STATUTS.map((s) => (
            <Puce
              key={s.code}
              libelle={s.libelle}
              emoji={s.emoji}
              active={code === s.code}
              onPress={() =>
                void definirStatut(
                  coupleId,
                  partenaireId,
                  s.code as CodeStatut,
                  mien?.note,
                )
              }
            />
          ))}
        </ScrollView>
      </View>
    </Carte>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center', gap: espacements.sm },
  surtitre: { flex: 1, minWidth: 0 },
  bloc: { gap: espacements.sm },
  puces: { gap: espacements.xs, paddingRight: espacements.md },
});
