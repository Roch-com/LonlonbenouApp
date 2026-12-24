import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Ecran, EnTeteApp, RECOUVREMENT } from '@/components/ui';

import { useNomEspace } from '@/features/reglages/stores/sessionServeurStore';
import { useAttentes } from '@/features/reglages/hooks/useAttentes';
import { BandeauReveil } from './BandeauReveil';
import { CadreAjout, PLACE_BOUTON_AJOUT } from './BoutonAjout';
import { enCascade, separerEnTete } from './composition';
import { FeuilleAttentes } from './FeuilleAttentes';
import { MenuPrincipal } from './MenuPrincipal';

interface Props {
  /** Nom de la section : le titre, si l'écran ne déclare pas d'`EnTete`. */
  section: string;
  /**
   * Prolonge la couverture dans le défilement, sur toute la largeur. L'accueil
   * y met le compteur : fixe, il aurait pris la moitié de l'écran.
   */
  heros?: ReactNode;
  children: ReactNode;
  /** Un écran conversationnel gère son propre défilement. */
  defilable?: boolean;
  onRafraichir?: () => void;
  rafraichissement?: boolean;
}

/**
 * Cadre des cinq écrans d'onglet : barre haute, menu, fond, défilement.
 *
 * Réunir les quatre ici plutôt que dans chaque écran garantit qu'ils ne
 * divergent pas — c'est précisément ce qui s'était produit, chaque écran
 * gérant ses marges à sa façon et aucun ne prévoyant la barre d'onglets.
 */
export function EcranOnglet({
  section,
  heros,
  children,
  defilable = true,
  onRafraichir,
  rafraichissement,
}: Props) {
  const nomEspace = useNomEspace();
  const [menuOuvert, setMenuOuvert] = useState(false);

  const [attentesOuvertes, setAttentesOuvertes] = useState(false);
  const attentes = useAttentes();
  const nonLues = attentes.reduce((somme, a) => somme + a.nombre, 0);

  const { enTete, contenu } = separerEnTete(children);

  return (
    <View style={styles.cadre}>
      <EnTeteApp
        titre={enTete?.titre ?? section}
        surtitre={enTete?.surtitre ?? nomEspace}
        sousFeuille={!heros}
        prolongee={!!heros}
        actions={[
          {
            icone: 'bell',
            libelle: 'Notifications',
            pastille: nonLues > 0 ? nonLues : undefined,
            onPress: () => setAttentesOuvertes(true),
          },
          {
            icone: 'menu',
            libelle: 'Menu',
            onPress: () => setMenuOuvert(true),
          },
        ]}
      />

      <View style={heros ? styles.plein : styles.feuille}>
        <BandeauReveil />

        <CadreAjout>
          {(avecAjout) => (
            <Ecran
              dansOnglets
              sousEnTete
              defilable={defilable}
              reserveBas={avecAjout ? PLACE_BOUTON_AJOUT : 0}
              {...(heros ? { heros } : {})}
              {...(onRafraichir ? { onRafraichir } : {})}
              {...(rafraichissement !== undefined ? { rafraichissement } : {})}
            >
              {enCascade(contenu, enTete?.sousTitre)}
            </Ecran>
          )}
        </CadreAjout>
      </View>

      <FeuilleAttentes
        visible={attentesOuvertes}
        onFermer={() => setAttentesOuvertes(false)}
        attentes={attentes}
      />
      <MenuPrincipal visible={menuOuvert} onFermer={() => setMenuOuvert(false)} />
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  cadre: { flex: 1, backgroundColor: colors.fond },
  plein: { flex: 1 },
  // La feuille remonte sur la couverture : c'est elle qui arrondit le bord.
  feuille: {
    flex: 1,
    marginTop: -RECOUVREMENT,
    borderTopLeftRadius: RECOUVREMENT,
    borderTopRightRadius: RECOUVREMENT,
    overflow: 'hidden',
    backgroundColor: colors.fond,
  },
}));
