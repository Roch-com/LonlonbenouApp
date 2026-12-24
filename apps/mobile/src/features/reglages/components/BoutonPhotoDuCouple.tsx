import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, margeEcran, rayons } from '@/design/theme';
import { usePhotoDuCouple } from '@/lib/portraits';
import type { SourcePhoto } from '../services/portraits';
import { useProfil } from '../stores/profilStore';
import { useAutre } from '../stores/sessionStore';
import { FeuillePhoto } from './FeuillePhoto';

/** Choisir la photo de couverture. Elle est aux deux : chacun peut la changer. */
export function BoutonPhotoDuCouple() {
  const colors = useCouleurs();
  const autre = useAutre();
  const photo = usePhotoDuCouple();
  const enCours = useProfil((e) => e.enCours);
  const [feuille, setFeuille] = useState(false);

  const choisir = async (source: SourcePhoto) => {
    await useProfil.getState().choisirPhoto(source, 'couple');
    const { erreur, accesRefuse, oublierLErreur } = useProfil.getState();
    if (!erreur) return;
    oublierLErreur();
    Alert.alert(
      'Photo non ajoutée',
      erreur,
      accesRefuse
        ? [
            { text: 'Fermer', style: 'cancel' },
            {
              text: 'Ouvrir les réglages',
              onPress: () => void Linking.openSettings(),
            },
          ]
        : [{ text: 'Fermer' }],
    );
  };

  return (
    <>
      <Pressable
        onPress={() => setFeuille(true)}
        disabled={enCours}
        accessibilityRole="button"
        accessibilityLabel={
          photo ? 'Changer votre photo de couple' : 'Ajouter une photo de vous deux'
        }
        accessibilityState={{ busy: enCours }}
        style={({ pressed }) => [styles.bouton, pressed && styles.presse]}
      >
        {enCours ? (
          <ActivityIndicator size="small" color={colors.surCouverture} />
        ) : (
          <Feather name="camera" size={18} color={colors.surCouverture} />
        )}
      </Pressable>
      <FeuillePhoto
        visible={feuille}
        onFermer={() => setFeuille(false)}
        titre="Votre photo de couple"
        presente={!!photo}
        onChoisir={(source) => void choisir(source)}
        onRetirer={() => useProfil.getState().retirerPhoto('couple')}
        retrait={{
          question: 'Supprimer votre photo de couple ?',
          suite: `Elle disparaîtra aussi chez ${autre.prenom}.`,
        }}
      />
    </>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bouton: {
    position: 'absolute',
    zIndex: 1,
    top: espacements.xs,
    right: margeEcran,
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surCouvertureVoile,
  },
  presse: { opacity: 0.6 },
}));
