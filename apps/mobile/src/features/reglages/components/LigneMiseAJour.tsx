import { Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { Jeton, Texte } from '@/components/ui';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements, rayons } from '@/design/theme';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useMiseAJour } from '../hooks/useMiseAJour';
import { versionInstallee as version } from '../services/miseAJour';

/** Ligne de réglage : la version à droite, une pastille quand une mise à jour attend. */
export function LigneMiseAJour() {
  const colors = useCouleurs();
  const router = useRouter();
  const { enAttente } = useMiseAJour();

  return (
    <Pressable
      // Les types de routes ne se régénèrent qu'au démarrage d'Expo.
      onPress={() => router.push('/version' as Href)}
      accessibilityRole="button"
      accessibilityLabel={`Version et mises à jour, version ${version}${
        enAttente ? ', une mise à jour vous attend' : ''
      }`}
      style={({ pressed }) => [styles.ligne, pressed && styles.pressee]}
    >
      <Jeton icone="download-cloud" ton="accent" />
      <Texte variante="corps" numberOfLines={2} style={styles.libelle}>
        Version et mises à jour
      </Texte>
      {enAttente ? <View style={styles.pastille} /> : null}
      <Texte variante="meta">{version}</Texte>
      <Feather name="chevron-right" size={18} color={colors.texteVoile} />
    </Pressable>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
    paddingVertical: espacements.sm,
    paddingHorizontal: espacements.xs,
    borderRadius: rayons.md,
    minHeight: 56,
  },
  pressee: { backgroundColor: colors.effleurement },
  libelle: { flex: 1, minWidth: 0 },
  pastille: {
    width: 9,
    height: 9,
    borderRadius: rayons.rond,
    backgroundColor: colors.tendresse,
  },
}));
