import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Theme } from '@lonlonbenu/shared';
import { Bouton, Jeton, Texte } from '@/components/ui';
import { useTheme } from '@/design/ThemeProvider';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements, margeEcran } from '@/design/theme';
import { BoutonNouvelleVersion } from './BoutonNouvelleVersion';

interface Props {
  lien: string;
  /** Absent tant que l'espace n'est pas configuré : il n'y a personne à prévenir. */
  onSos?: () => void;
}

/**
 * La version installée ne sait plus parler au serveur.
 *
 * Une vue par-dessus tout, et non une `Modal` : le SOS s'ouvre dans la pile du
 * routeur, et une modale native resterait devant lui.
 */
export function VersionExigee({ lien, onSos }: Props) {
  const { mode } = useTheme();
  const marges = useSafeAreaInsets();

  return (
    <View
      accessibilityViewIsModal
      style={[
        styles.fond,
        {
          paddingTop: marges.top + espacements.xl,
          paddingBottom: marges.bottom + espacements.lg,
        },
      ]}
    >
      <StatusBar style={mode === 'sombre' ? 'light' : 'dark'} />
      <View style={styles.message}>
        <Jeton icone="download-cloud" ton="accent" taille={72} />
        <Texte variante="affiche" accessibilityRole="header" style={styles.centre}>
          Une nouvelle version vous attend
        </Texte>
        <Texte variante="corpsDoux" style={styles.centre}>
          Installez-la pour continuer. Vos échanges sont gardés.
        </Texte>
      </View>
      <BoutonNouvelleVersion lien={lien} />
      {onSos ? <Bouton libelle="SOS" ton="urgence" onPress={onSos} /> : null}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  fond: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Au-dessus des cartes : sur Android, c'est l'élévation qui ordonne.
    zIndex: 10,
    elevation: 10,
    paddingHorizontal: margeEcran,
    gap: espacements.sm,
    backgroundColor: colors.fond,
  },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: espacements.md,
  },
  centre: { textAlign: 'center' },
}));
