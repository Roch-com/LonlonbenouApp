import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import { Jeton, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';

const ACCES = [
  { libelle: 'Cycle', icone: 'droplet', ton: 'tendresse', chemin: '/cycle' },
  { libelle: 'Souvenirs', icone: 'image', ton: 'accent', chemin: '/memoire' },
  { libelle: 'Complicité', icone: 'sun', ton: 'or', chemin: '/complicite' },
  {
    libelle: 'Croissance',
    icone: 'trending-up',
    ton: 'accent',
    chemin: '/croissance',
  },
] as const;

/**
 * Les quatre modules qui n'ont pas d'onglet à eux.
 *
 * Ils ne se trouvaient que dans le menu, derrière trois traits : on pouvait
 * utiliser l'application des semaines sans savoir qu'ils existaient.
 */
export function AccesRapides() {
  const router = useRouter();

  return (
    <View style={styles.rangee}>
      {ACCES.map(({ libelle, icone, ton, chemin }) => {
        return (
          <Pressable
            key={libelle}
            onPress={() => router.navigate(chemin as never)}
            accessibilityRole="button"
            accessibilityLabel={libelle}
            style={({ pressed }) => [styles.acces, pressed && styles.presse]}
          >
            <Jeton icone={icone} ton={ton} taille={52} />
            <Texte
              variante="meta"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={styles.libelle}
            >
              {libelle}
            </Texte>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  rangee: { flexDirection: 'row', gap: espacements.xs },
  acces: { flex: 1, minWidth: 0, alignItems: 'center', gap: espacements.xs },
  presse: { opacity: 0.6 },
  libelle: { color: colors.texte },
}));
