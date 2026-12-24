import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { StatusBar } from 'expo-status-bar';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Couverture } from './Couverture';
import { Texte } from './Texte';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, margeEcran, palette, rayons } from '@/design/theme';

interface ActionEnTete {
  icone: keyof typeof Feather.glyphMap;
  libelle: string;
  onPress: () => void;
  /** Pastille de rappel — un nombre, ou un simple point si `true`. */
  pastille?: number | boolean;
}

interface Props {
  titre: string;
  surtitre?: string;
  /**
   * Ligne sous le titre. Un nœud et non une chaîne : la présence dans la
   * conversation y anime trois points pendant que l'autre écrit.
   */
  sousTitre?: ReactNode;
  actions?: ActionEnTete[];
  /** Flèche de retour à gauche, à la place de la marque. */
  onRetour?: () => void;
  /** À gauche du titre : un portrait, dans la conversation. */
  embleme?: ReactNode;
  /** Réserve la place où la feuille de contenu vient se poser. */
  sousFeuille?: boolean;
  /** Une couverture continue juste en dessous : la barre reste unie. */
  prolongee?: boolean;
}

/** De combien la feuille de contenu remonte sur la couverture. */
export const RECOUVREMENT = rayons.lg;

/**
 * En-tête persistant des écrans d'onglet.
 *
 * Il existe pour deux raisons. La première est d'orientation : sans lui, rien
 * n'indiquait où l'on se trouvait ni comment atteindre les réglages, qui
 * n'étaient joignables qu'en fouillant un onglet. La seconde est de tenue —
 * une app sans chrome haut paraît inachevée, quelle que soit la qualité du
 * contenu en dessous.
 *
 * Il porte le titre de l'écran, et lui seul. Le nom de l'espace s'y affichait
 * en grand au-dessus d'un second titre dans le défilement : chaque écran
 * s'annonçait deux fois.
 */
export function EnTeteApp({
  titre,
  surtitre,
  sousTitre,
  actions = [],
  onRetour,
  embleme,
  sousFeuille = false,
  prolongee = false,
}: Props) {
  const colors = useCouleurs();
  const marges = useSafeAreaInsets();

  return (
    <Couverture
      {...(prolongee ? { raccord: 'barre' as const } : {})}
      style={{
        paddingTop: marges.top + espacements.xs,
        paddingBottom: espacements.sm + (sousFeuille ? RECOUVREMENT : 0),
      }}
    >
      {/* La couverture est sombre dans les deux thèmes : l'heure et la
          batterie doivent rester claires dessus. */}
      <StatusBar style="light" />

      <View style={styles.rangee}>
        {onRetour ? (
          <Pressable
            onPress={onRetour}
            accessibilityRole="button"
            accessibilityLabel="Revenir en arrière"
            hitSlop={12}
            style={({ pressed }) => [styles.bouton, pressed && styles.presse]}
          >
            <Feather name="chevron-left" size={22} color={colors.surCouverture} />
          </Pressable>
        ) : null}

        {embleme}

        <View style={styles.identite}>
          {surtitre ? (
            <Texte variante="petit" numberOfLines={1} style={styles.surtitre}>
              {surtitre}
            </Texte>
          ) : null}
          <Texte
            variante="affiche"
            numberOfLines={2}
            accessibilityRole="header"
            style={styles.titre}
          >
            {titre}
          </Texte>
          {sousTitre}
        </View>

        <View style={styles.actions}>
          {actions.map((action) => (
            <Pressable
              key={action.libelle}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.libelle}
              hitSlop={10}
              style={({ pressed }) => [styles.bouton, pressed && styles.presse]}
            >
              <Feather name={action.icone} size={20} color={colors.surCouverture} />
              {action.pastille ? (
                <View style={styles.pastille}>
                  {typeof action.pastille === 'number' ? (
                    <Texte variante="meta" style={styles.pastilleTexte}>
                      {action.pastille > 9 ? '9+' : action.pastille}
                    </Texte>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
      </View>
    </Couverture>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  rangee: {
    minHeight: chrome.enTete,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xs,
    paddingHorizontal: margeEcran,
  },
  // `flex: 1` et `minWidth: 0` : sans quoi un nom d'espace long pousse les
  // actions hors de l'écran au lieu de se tronquer lui-même.
  identite: { flex: 1, minWidth: 0, gap: 1 },
  surtitre: { color: colors.surCouvertureDoux },
  titre: { color: colors.surCouverture, fontSize: 30, lineHeight: 34 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: espacements.xs },
  bouton: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    borderRadius: rayons.rond,
    backgroundColor: colors.surCouvertureVoile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presse: { opacity: 0.6 },
  pastille: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: rayons.rond,
    backgroundColor: palette.rose,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleTexte: { color: colors.surCouverture, fontSize: 10, lineHeight: 13 },
}));
