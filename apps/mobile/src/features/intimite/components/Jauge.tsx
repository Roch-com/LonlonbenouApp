import { View } from 'react-native';
import type { Possibilite, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { rayons } from '@/design/theme';

const NIVEAUX: Record<Possibilite, number> = { faible: 1, moyenne: 2, elevee: 3 };

/** Trois crans : le niveau se lit sans dépendre de la couleur. */
export function Jauge({ possibilite }: { possibilite: Possibilite }) {
  return (
    <View style={styles.jauge} accessible={false}>
      {[1, 2, 3].map((cran) => (
        <View
          key={cran}
          style={[styles.cran, cran <= NIVEAUX[possibilite] && styles.cranPlein]}
        />
      ))}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  jauge: { flexDirection: 'row', gap: 3 },
  cran: {
    width: 14,
    height: 6,
    borderRadius: rayons.rond,
    backgroundColor: colors.bordureNette,
  },
  cranPlein: { backgroundColor: colors.tendresse },
}));
