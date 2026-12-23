import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  View,
  type ImageResizeMode,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { TaillePhoto, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { lirePhoto, photoEnMemoire } from '../services/photos';

interface Props {
  /**
   * Clé du couple, dérivée une fois pour toute la liste : la recalculer pour
   * chaque vignette ferait saccader le défilement.
   */
  cle: Uint8Array | undefined;
  coupleId: string;
  id: string;
  taille: TaillePhoto;
  etiquette: string;
  style?: StyleProp<ViewStyle>;
  cadrage?: ImageResizeMode;
}

/**
 * Une photo de l'album, ouverte au moment de s'afficher.
 *
 * La vignette sert d'attente à la grande : on voit l'image tout de suite, un
 * peu floue, plutôt qu'un rond qui tourne sur du noir.
 */
export function PhotoScellee({
  cle,
  coupleId,
  id,
  taille,
  etiquette,
  style,
  cadrage = 'cover',
}: Props) {
  const colors = useCouleurs();
  const [image, setImage] = useState(() => photoEnMemoire(id, taille));
  const [echec, setEchec] = useState(false);

  useEffect(() => {
    if (!cle || image) return;
    let annule = false;
    setEchec(false);
    lirePhoto(cle, coupleId, id, taille)
      .then((lue) => !annule && setImage(lue))
      .catch(() => !annule && setEchec(true));
    return () => {
      annule = true;
    };
  }, [cle, coupleId, id, taille, image]);

  const montree = image ?? photoEnMemoire(id, 'vignette');

  return (
    <View
      style={[styles.cadre, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={echec ? `${etiquette}, indisponible` : etiquette}
    >
      {montree ? (
        <Image
          source={{ uri: montree }}
          style={styles.image}
          resizeMode={cadrage}
        />
      ) : null}
      {echec && !montree ? (
        <Feather name="image" size={22} color={colors.texteVoile} />
      ) : null}
      {!image && !echec ? <ActivityIndicator color={colors.accent} /> : null}
    </View>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  cadre: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { position: 'absolute', width: '100%', height: '100%' },
}));
