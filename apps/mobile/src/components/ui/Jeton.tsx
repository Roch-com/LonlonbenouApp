import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useCouleurs } from '@/design/ThemeProvider';
import {
  Pictogramme,
  couleursDuTon,
  tonDuPicto,
  type TonPicto,
} from './Pictogramme';

interface Props {
  emoji?: string;
  icone?: keyof typeof Feather.glyphMap;
  taille?: number;
  ton?: TonPicto;
}

/**
 * Case de couleur douce qui porte une icône.
 *
 * Sa forme est celle du sceau, un carré très arrondi, et non un rond : c'est
 * le même geste répété en petit. La taille fixe aligne les colonnes de texte.
 */
export function Jeton({ emoji, icone, taille = 42, ton }: Props) {
  const colors = useCouleurs();
  const { trait, fond } = couleursDuTon(ton ?? tonDuPicto(emoji), colors);
  return (
    <View
      style={{
        width: taille,
        height: taille,
        borderRadius: taille * 0.34,
        backgroundColor: fond,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {icone ? (
        <Feather name={icone} size={Math.round(taille * 0.44)} color={trait} />
      ) : emoji ? (
        <Pictogramme
          emoji={emoji}
          taille={Math.round(taille * 0.52)}
          couleur={trait}
        />
      ) : null}
    </View>
  );
}
