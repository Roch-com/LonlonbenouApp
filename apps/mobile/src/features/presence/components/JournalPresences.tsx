import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Carte, FeuilleActions, Texte } from '@/components/ui';
import { chrome, espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { useSession } from '@/features/reglages/stores/sessionStore';
import {
  usePresenceLisible,
  type PresenceLisible,
} from '../hooks/useLecturesDechiffrees';
import { usePresence } from '../stores/presenceStore';

type CheckInLisible = PresenceLisible['checkIns'][number];

/** Les derniers check-ins des deux. Seuls les siens se touchent. */
export function JournalPresences() {
  const couple = useSession((e) => e.couple);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const moiId = useSessionServeur((e) => e.partenaireId);
  const supprimer = usePresence((e) => e.supprimerCheckIn);
  const erreur = usePresence((e) => e.erreur);
  const { checkIns } = usePresenceLisible();

  // Le check-in reste retenu pendant que la feuille se referme.
  const [choisi, setChoisi] = useState<CheckInLisible>();
  const [feuille, setFeuille] = useState(false);

  return (
    <Carte>
      <Texte variante="surtitre">Journal des présences</Texte>
      {checkIns.length === 0 ? (
        <Texte variante="corpsDoux" style={styles.vide}>
          Aucun check-in pour l’instant.
        </Texte>
      ) : (
        <View style={styles.journal}>
          {checkIns.slice(0, 8).map((c) => {
            const auteur = couple.partenaires.find((p) => p.id === c.partenaireId);
            const contenu = (
              <>
                <Texte variante="corps">
                  {auteur?.prenom ?? '—'} · {c.lieu}
                </Texte>
                <Texte variante="petit">
                  {ilYA(c.faitLe)}
                  {c.mot ? ` — « ${c.mot} »` : ''}
                </Texte>
              </>
            );
            return c.partenaireId === moiId ? (
              <Pressable
                key={c.id}
                onPress={() => {
                  setChoisi(c);
                  setFeuille(true);
                }}
                accessibilityRole="button"
                accessibilityHint="Ouvre les actions"
                style={({ pressed }) => [styles.entree, pressed && styles.pressee]}
              >
                {contenu}
              </Pressable>
            ) : (
              <View key={c.id} style={styles.entree}>
                {contenu}
              </View>
            );
          })}
        </View>
      )}

      {choisi && coupleId && moiId ? (
        <FeuilleActions
          visible={feuille}
          onFermer={() => setFeuille(false)}
          titre={choisi.lieu}
          sousTitre={ilYA(choisi.faitLe)}
          actions={[
            {
              libelle: 'Supprimer',
              icone: 'trash-2',
              grave: true,
              annulable: true,
              onPress: () => supprimer(coupleId, moiId, choisi.id),
            },
          ]}
          erreur={erreur}
        />
      ) : null}
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  vide: { marginTop: espacements.sm },
  journal: { marginTop: espacements.md, gap: espacements.sm },
  entree: {
    gap: espacements.xxs,
    minHeight: chrome.toucheMin,
    paddingBottom: espacements.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.bordure,
  },
  pressee: { backgroundColor: colors.effleurement },
}));
