import { Pressable, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { espacements, rayons } from '@/design/theme';

/**
 * Ce que le score fait et ne fait pas, en clair.
 *
 * Consultable **à tout moment**, y compris avant d'activer le module : on ne
 * demande pas un consentement à quelqu'un qui n'a pas pu lire ce à quoi il
 * consent. D'où l'icône d'information présente dans les deux états de
 * `SectionScore`, et cette page atteignable en permanence.
 */

/** Version courte, affichée en permanence sous le score. */
export const RESUME_TRANSPARENCE =
  'Ce score parle de gestes, pas de personnes. Il est le même pour vous deux et ne ' +
  'compte que ce qui passe par l’app.';

/** Bouton d'accès, à placer près de tout affichage du score. */
export function BoutonTransparence() {
  const colors = useCouleurs();
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Comprendre le score"
      accessibilityHint="Ouvre l’explication complète du calcul"
      onPress={() => router.push('/transparence-score')}
      hitSlop={12}
      style={({ pressed }) => [styles.bouton, pressed && styles.boutonPresse]}
    >
      <Feather name="info" size={18} color={colors.accentFonce} />
    </Pressable>
  );
}

const SECTIONS: { titre: string; paragraphes: string[] }[] = [
  {
    titre: 'Ce qu’il regarde',
    paragraphes: [
      'Vos gestes dans l’app : messages, humeurs, statuts, check-ins, gratitudes, lettres envoyées et axes.',
      'Jamais le contenu : seulement le type de geste, son auteur et le jour. Vos brouillons ne comptent pas.',
    ],
  },
  {
    titre: 'Ce qu’il ne fait pas',
    paragraphes: [
      'Il ne note personne : un seul score, le même pour vous deux.',
      'Il ne récompense pas le volume : cinquante messages en un jour comptent comme un seul jour vivant.',
      'Aucune série à tenir, aucun compte à rebours.',
    ],
  },
  {
    titre: 'Comment il est calculé',
    paragraphes: [
      'Sur quatorze jours :',
      'Régularité, 45 % — les jours où quelque chose s’est passé.',
      'Élan partagé, 35 % — l’équilibre entre vos deux rythmes, sans dire lequel est lequel.',
      'Variété, 20 % — les différentes façons de vous rejoindre.',
    ],
  },
  {
    titre: 'Les suggestions privées',
    paragraphes: [
      'Elles apparaissent si vous passez moins souvent que d’habitude. Vous seul·e les voyez.',
      'Si c’est votre partenaire qui s’éloigne, l’app ne vous le signale pas.',
    ],
  },
  {
    titre: 'Sa limite',
    paragraphes: [
      'Il mesure l’app, pas votre couple. Une semaine ensemble sans téléphone le fera baisser, et c’est très bien.',
    ],
  },
];

export function TransparenceScore() {
  return (
    <EcranModale section="Transparence">
      <EnTete surtitre="Score d’implication" titre="Comment il marche" />

      {SECTIONS.map((section) => (
        <Carte key={section.titre}>
          <Texte variante="surtitre">{section.titre}</Texte>
          <View style={styles.paragraphes}>
            {section.paragraphes.map((p) => (
              <Texte key={p.slice(0, 24)} variante="corps">
                {p}
              </Texte>
            ))}
          </View>
        </Carte>
      ))}
    </EcranModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bouton: {
    width: 32,
    height: 32,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fondNuance,
  },
  boutonPresse: { opacity: 0.7 },
  paragraphes: { marginTop: espacements.sm, gap: espacements.md },
}));
