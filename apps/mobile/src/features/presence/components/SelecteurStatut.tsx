import { ScrollView, StyleSheet, View } from 'react-native';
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

  if (!coupleId || !partenaireId) return null;

  return (
    <Carte compacte>
      <View style={styles.bloc}>
        <Texte variante="surtitre">Mon statut</Texte>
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
              active={mien?.code === s.code}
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
  bloc: { gap: espacements.sm },
  puces: { gap: espacements.xs, paddingRight: espacements.md },
});
