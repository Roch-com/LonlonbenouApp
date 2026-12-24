import { Pressable, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Couverture } from './Couverture';
import { RECOUVREMENT } from './EnTeteApp';
import { Texte } from './Texte';
import { chrome, espacements, margeEcran, rayons } from '@/design/theme';

interface Props {
  titre?: string;
  /** Le contexte, en petit au-dessus du titre. */
  surtitre?: string;
  /** Libellé du bouton de fermeture, lu par les lecteurs d'écran. */
  libelleFermeture?: string;
  onFermer?: () => void;
  /** Page ouverte depuis une autre : une flèche à gauche, au lieu de la croix. */
  retour?: boolean;
}

/**
 * Barre de fermeture des écrans présentés en modale.
 *
 * Sur Android, une modale sans bouton de fermeture n'offre que le geste retour
 * système — invisible, et introuvable pour qui ne le connaît pas. Plusieurs
 * écrans de l'app étaient dans ce cas : on y entrait sans savoir en sortir.
 */
export function EnTeteModale({
  titre,
  surtitre,
  libelleFermeture = 'Fermer',
  onFermer,
  retour,
}: Props) {
  const colors = useCouleurs();
  const router = useRouter();
  const marges = useSafeAreaInsets();

  const fermer = () => {
    if (onFermer) return onFermer();
    if (router.canGoBack()) return router.back();
    // Une modale ouverte en lien direct n'a pas d'historique : on renvoie à
    // l'accueil plutôt que de laisser un bouton sans effet.
    router.replace('/');
  };

  const bouton = (
    <Pressable
      onPress={fermer}
      accessibilityRole="button"
      accessibilityLabel={retour ? 'Revenir' : libelleFermeture}
      hitSlop={12}
      style={({ pressed }) => [styles.fermeture, pressed && styles.pressee]}
    >
      <Feather
        name={retour ? 'arrow-left' : 'x'}
        size={20}
        color={colors.surCouverture}
      />
    </Pressable>
  );

  return (
    <Couverture style={[styles.barre, { paddingTop: marges.top + espacements.xs }]}>
      <StatusBar style="light" />
      {retour ? bouton : null}
      <View style={styles.titreBloc}>
        {surtitre ? (
          <Texte variante="petit" numberOfLines={1} style={styles.surtitre}>
            {surtitre}
          </Texte>
        ) : null}
        {titre ? (
          <Texte
            variante="affiche"
            numberOfLines={2}
            accessibilityRole="header"
            style={styles.titre}
          >
            {titre}
          </Texte>
        ) : null}
      </View>

      {retour ? null : bouton}
    </Couverture>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  barre: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.md,
    paddingHorizontal: margeEcran,
    paddingBottom: espacements.sm + RECOUVREMENT,
  },
  titreBloc: { flex: 1, minWidth: 0, gap: 1 },
  surtitre: { color: colors.surCouvertureDoux },
  titre: { color: colors.surCouverture, fontSize: 30, lineHeight: 34 },
  fermeture: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    borderRadius: rayons.rond,
    backgroundColor: colors.surCouvertureVoile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressee: { opacity: 0.6 },
}));
