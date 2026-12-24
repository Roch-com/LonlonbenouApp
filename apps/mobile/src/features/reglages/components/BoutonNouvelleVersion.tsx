import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Bouton, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { ouvrirLeTelechargement } from '../services/miseAJour';

interface Props {
  lien: string;
  onOuvert?: () => void;
}

/** « Mettre à jour », et la raison à l'écran si le lien ne s'ouvre pas. */
export function BoutonNouvelleVersion({ lien, onOuvert }: Props) {
  const [echec, setEchec] = useState(false);

  const ouvrir = async () => {
    const ouvert = await ouvrirLeTelechargement(lien);
    setEchec(!ouvert);
    if (ouvert) onOuvert?.();
  };

  return (
    <View style={styles.bloc}>
      <Bouton libelle="Mettre à jour" onPress={() => void ouvrir()} />
      {echec ? (
        <Texte
          variante="petit"
          style={styles.echec}
          accessibilityLiveRegion="polite"
        >
          Le lien ne s’est pas ouvert. Réessayez dans un instant.
        </Texte>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: espacements.sm, alignSelf: 'stretch' },
  echec: { textAlign: 'center' },
});
