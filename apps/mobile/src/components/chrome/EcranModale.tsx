import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Ecran, EnTeteModale, RECOUVREMENT } from '@/components/ui';
import { enCascade, separerEnTete } from './composition';

interface Props {
  /** Court libellé de contexte, au-dessus du titre. */
  section?: string;
  children: ReactNode;
  defilable?: boolean;
  onFermer?: () => void;
  /** Page ouverte depuis une autre : une flèche de retour remplace la croix. */
  retour?: boolean;
}

/**
 * Cadre des écrans présentés en surimpression.
 *
 * Sa raison d'être tient dans la croix en haut à droite. Sur Android, une
 * modale sans bouton de fermeture ne se quitte que par le geste retour — rien
 * à l'écran ne l'annonce, et plusieurs écrans de l'app se refermaient ainsi
 * sur qui ne connaissait pas le geste.
 */
export function EcranModale({
  section,
  children,
  defilable = true,
  onFermer,
  retour,
}: Props) {
  const { enTete, contenu } = separerEnTete(children);
  const titre = enTete?.titre ?? section;
  const surtitre = enTete ? (enTete.surtitre ?? section) : undefined;

  return (
    <View style={styles.cadre}>
      <EnTeteModale
        {...(titre ? { titre } : {})}
        {...(surtitre && surtitre !== titre ? { surtitre } : {})}
        {...(onFermer ? { onFermer } : {})}
        {...(retour ? { retour } : {})}
      />
      <View style={styles.feuille}>
        <Ecran sousEnTete defilable={defilable}>
          {enCascade(contenu, enTete?.sousTitre)}
        </Ecran>
      </View>
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  cadre: { flex: 1, backgroundColor: colors.fond },
  feuille: {
    flex: 1,
    marginTop: -RECOUVREMENT,
    borderTopLeftRadius: RECOUVREMENT,
    borderTopRightRadius: RECOUVREMENT,
    overflow: 'hidden',
    backgroundColor: colors.fond,
  },
}));
