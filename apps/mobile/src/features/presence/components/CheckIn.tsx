import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LIEUX_SUGGERES } from '@lonlonbenu/shared';
import { BoutonAjout } from '@/components/chrome';
import { Champ, FeuilleModale, Puce } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { FormulaireFeuille } from '@/features/vie-pratique/components/FormulaireFeuille';
import { usePresence } from '../stores/presenceStore';

/**
 * Check-in P0 : le lieu est choisi ou saisi à la main. Rien n'est capté
 * automatiquement — et **le lieu part scellé** : le serveur le range sans
 * pouvoir le lire.
 */
export function CheckIn() {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const faireUnCheckIn = usePresence((e) => e.faireUnCheckIn);
  const erreur = usePresence((e) => e.erreur);

  const [visible, setVisible] = useState(false);
  const [lieu, setLieu] = useState('');
  const [mot, setMot] = useState('');

  if (!coupleId || !partenaireId) return null;

  const fermer = () => setVisible(false);

  return (
    <>
      <BoutonAjout libelle="Dire où je suis" onPress={() => setVisible(true)} />
      <FeuilleModale visible={visible} onFermer={fermer} titre="Où êtes-vous ?">
        <FormulaireFeuille
          libelle="Partager"
          complet={!!lieu.trim()}
          onValider={() => faireUnCheckIn(coupleId, partenaireId, lieu, mot)}
          onFini={() => {
            setLieu('');
            setMot('');
            fermer();
          }}
          onAnnuler={fermer}
          erreur={erreur}
        >
          <View style={styles.puces}>
            {LIEUX_SUGGERES.map((suggestion) => (
              <Puce
                key={suggestion}
                libelle={suggestion}
                active={lieu === suggestion}
                onPress={() => setLieu(suggestion)}
              />
            ))}
          </View>
          <Champ
            placeholder="Ou un autre endroit…"
            value={lieu}
            onChangeText={setLieu}
          />
          <Champ
            placeholder="Un mot, si vous voulez"
            value={mot}
            onChangeText={setMot}
          />
        </FormulaireFeuille>
      </FeuilleModale>
    </>
  );
}

const styles = StyleSheet.create({
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
});
