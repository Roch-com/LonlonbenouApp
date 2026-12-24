import { useState } from 'react';
import { View } from 'react-native';
import { Bouton, FeuilleModale, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { redemarrer } from '../services/miseAJour';

interface Props {
  visible: boolean;
  onFermer: () => void;
}

/**
 * Un mot avant de redémarrer.
 *
 * La conversation et la lettre en cours sont gardées sur le téléphone
 * (`lib/brouillons`). Les autres formulaires ouverts, non.
 */
export function ConfirmationRedemarrage({ visible, onFermer }: Props) {
  const [enCours, setEnCours] = useState(false);
  const [refus, setRefus] = useState<string>();

  const fermer = () => {
    setRefus(undefined);
    onFermer();
  };

  const confirmer = async () => {
    setRefus(undefined);
    setEnCours(true);
    const resultat = await redemarrer();
    if (resultat === 'lance') return;
    setEnCours(false);
    setRefus(
      resultat === 'en_appel'
        ? 'Un appel est en cours. Ce sera possible juste après.'
        : 'Le redémarrage n’a pas abouti. Fermez puis rouvrez l’application.',
    );
  };

  return (
    <FeuilleModale
      visible={visible}
      onFermer={fermer}
      titre="Redémarrer maintenant ?"
      sousTitre="Votre message et votre lettre en cours sont gardés."
    >
      <View style={{ gap: espacements.sm }}>
        {refus ? (
          <Texte variante="petit" accessibilityLiveRegion="polite">
            {refus}
          </Texte>
        ) : null}
        <Bouton
          libelle="Redémarrer"
          enCours={enCours}
          onPress={() => void confirmer()}
        />
        <Bouton libelle="Pas maintenant" ton="discret" onPress={fermer} />
      </View>
    </FeuilleModale>
  );
}
