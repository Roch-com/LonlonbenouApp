import { useState } from 'react';
import { Image, View } from 'react-native';
import type { Partenaire, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { palette, rayons } from '@/design/theme';
import { usePortrait } from '@/lib/portraits';
import { Texte } from './Texte';

interface Props {
  partenaire: Partenaire;
  taille?: number;
  /** Cerclé d'ivoire, pour se détacher de la couverture ou d'un autre portrait. */
  surCouverture?: boolean;
}

export function Avatar({ partenaire, taille = 44, surCouverture }: Props) {
  const colors = useCouleurs();
  const portrait = usePortrait(partenaire.id);
  const image = partenaire.photoUrl ?? portrait;
  const [illisible, setIllisible] = useState<string>();
  const forme = {
    width: taille,
    height: taille,
    borderRadius: rayons.rond,
  };

  if (image && image !== illisible) {
    return (
      <Image
        source={{ uri: image }}
        // Le fondu d'Android rejouerait à chaque écran, sur une image déjà là.
        fadeDuration={0}
        onError={() => setIllisible(image)}
        style={[forme, styles.image, surCouverture && styles.cercle]}
        accessibilityLabel={partenaire.prenom}
      />
    );
  }

  return (
    <View style={[forme, styles.initiales, surCouverture && styles.cercle]}>
      <Texte
        variante="titre"
        style={{
          color: surCouverture ? palette.bleuFonce : colors.accentFonce,
          fontSize: taille * 0.5,
          lineHeight: taille * 0.62,
        }}
      >
        {partenaire.initiales}
      </Texte>
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  image: { backgroundColor: colors.fondNuance },
  initiales: {
    backgroundColor: colors.fondNuance,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Mêmes teintes dans les deux thèmes, comme la couverture elle-même.
  cercle: {
    borderWidth: 3,
    borderColor: colors.surCouverture,
    backgroundColor: palette.ivoireOmbre,
  },
}));
