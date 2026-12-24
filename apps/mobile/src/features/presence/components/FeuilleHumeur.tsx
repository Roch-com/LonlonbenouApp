import { useState } from 'react';
import { Keyboard, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { HUMEURS, type Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { FeuilleModale, Pictogramme, Texte } from '@/components/ui';
import { chrome } from '@/design/theme';
import { usePresenceLisible } from '../hooks/useLecturesDechiffrees';
import { usePresence } from '../stores/presenceStore';
import { SelecteurHumeur } from './SelecteurHumeur';

/**
 * L'humeur du jour, à portée du champ de saisie.
 *
 * Elle se tenait au tout début du fil, au-dessus du premier message : personne
 * ne remontait jusque-là. Le bouton porte l'humeur posée, s'il y en a une.
 */
export function BoutonHumeur() {
  const colors = useCouleurs();
  const { monHumeur } = usePresenceLisible();
  const erreur = usePresence((e) => e.erreur);
  const [ouverte, setOuverte] = useState(false);
  const choisie = HUMEURS.find((h) => h.code === monHumeur?.code);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          choisie ? `Mon humeur : ${choisie.libelle}. Changer` : 'Dire mon humeur'
        }
        onPress={() => {
          Keyboard.dismiss();
          setOuverte(true);
        }}
        style={({ pressed }) => [styles.bouton, pressed && styles.presse]}
      >
        {choisie ? (
          <Pictogramme emoji={choisie.emoji} taille={22} />
        ) : (
          <Feather name="sun" size={20} color={colors.texteDoux} />
        )}
      </Pressable>

      <FeuilleModale visible={ouverte} onFermer={() => setOuverte(false)}>
        <SelecteurHumeur />
        {erreur ? <Texte variante="petit">{erreur}</Texte> : null}
      </FeuilleModale>
    </>
  );
}

const styles = stylesDynamiques((_: Theme) => ({
  bouton: {
    width: chrome.toucheMin,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presse: { opacity: 0.6 },
}));
