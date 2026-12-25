import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BandeauAnnuler } from '@/components/ui/BandeauAnnuler';
import { chrome, espacements, margeEcran } from '@/design/theme';
import { conclure, useSuppression } from '@/lib/suppression';
import { PLACE_BOUTON_AJOUT } from './BoutonAjout';

/**
 * Le bandeau « Annuler », par-dessus n'importe quel écran.
 *
 * Une feuille ouverte le recouvrirait : `FeuilleModale` porte le sien.
 */
export function CoucheAnnuler() {
  const marges = useSafeAreaInsets();
  const visible = useSuppression((e) => !!e.proposee || !!e.echec);

  // L'application rangée peut être tuée à tout moment : on n'attend plus.
  useEffect(() => {
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'background') void conclure();
    });
    return () => abonnement.remove();
  }, []);

  if (!visible) return null;

  const bandeau = (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: margeEcran,
        right: margeEcran,
        // Au-dessus du « + », qu'on doit pouvoir toucher pendant ce temps.
        bottom:
          chrome.barreOnglets + marges.bottom + PLACE_BOUTON_AJOUT + espacements.md,
      }}
    >
      <BandeauAnnuler />
    </View>
  );

  // Sur iOS, un écran présenté en modale passe devant la racine.
  return Platform.OS === 'ios' ? (
    <FullWindowOverlay>{bandeau}</FullWindowOverlay>
  ) : (
    bandeau
  );
}
