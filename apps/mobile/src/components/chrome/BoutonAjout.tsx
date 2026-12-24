import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, margeEcran, ombres, rayons } from '@/design/theme';

interface Ajout {
  /** Lu par les lecteurs d'écran : « Ajouter une sortie ». */
  libelle: string;
  ouvrir: () => void;
}

const PoserAjout = createContext<((ajout: Ajout | undefined) => void) | undefined>(
  undefined,
);

/** Diamètre du bouton, et place à réserver sous le contenu pour lui. */
const TAILLE = 56;
export const PLACE_BOUTON_AJOUT = TAILLE + espacements.md;

/**
 * Déclare ce que le « + » de l'écran ajoute.
 *
 * Se pose n'importe où dans un `EcranOnglet`, jusque dans une section : le
 * bouton, lui, apparaît toujours au même endroit, en bas à droite. Un seul par
 * écran. Il disparaît avec le composant qui l'a déclaré.
 */
export function BoutonAjout({
  libelle,
  onPress,
}: {
  libelle: string;
  onPress: () => void;
}) {
  const poser = useContext(PoserAjout);
  // La dernière fonction, sans redessiner l'écran à chaque rendu de la section.
  const dernier = useRef(onPress);
  useEffect(() => {
    dernier.current = onPress;
  });

  useEffect(() => {
    poser?.({ libelle, ouvrir: () => dernier.current() });
    return () => poser?.(undefined);
  }, [poser, libelle]);

  return null;
}

/** Côté cadre : porte le bouton et dit au contenu s'il est là. */
export function CadreAjout({
  children,
}: {
  children: (present: boolean) => ReactNode;
}) {
  const colors = useCouleurs();
  const marges = useSafeAreaInsets();
  const [ajout, setAjout] = useState<Ajout>();

  return (
    <PoserAjout.Provider value={setAjout}>
      {children(!!ajout)}
      {ajout ? (
        <Pressable
          onPress={ajout.ouvrir}
          accessibilityRole="button"
          accessibilityLabel={ajout.libelle}
          style={({ pressed }) => [
            styles.bouton,
            { bottom: chrome.barreOnglets + marges.bottom + espacements.md },
            pressed && styles.presse,
          ]}
        >
          <Feather name="plus" size={26} color={colors.texteInverse} />
        </Pressable>
      ) : null}
    </PoserAjout.Provider>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bouton: {
    position: 'absolute',
    right: margeEcran,
    width: TAILLE,
    height: TAILLE,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
    ...ombres.flottant,
  },
  presse: { opacity: 0.8 },
}));
