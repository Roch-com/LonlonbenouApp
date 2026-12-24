import { Image, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import type { Partenaire } from '@lonlonbenu/shared';
import { Texte } from './Texte';
import { palette, rayons } from '@/design/theme';

interface Props {
  partenaire: Partenaire;
  taille?: number;
  /** Cerclé d'ivoire, pour se détacher de la couverture ou d'un autre portrait. */
  surCouverture?: boolean;
}

export function Avatar({ partenaire, taille = 44, surCouverture }: Props) {
  const colors = useCouleurs();
  const forme = {
    width: taille,
    height: taille,
    borderRadius: rayons.rond,
  };

  if (partenaire.photoUrl) {
    return (
      <Image
        source={{ uri: partenaire.photoUrl }}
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
