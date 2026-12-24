import { useEffect } from 'react';
import { View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { espacements } from '@/design/theme';
import { GardeModuleSensible } from '@/features/reglages/components/GardeModuleSensible';
import { LieuxFavoris } from '../components/LieuxFavoris';
import { SuiviContinu } from '../components/SuiviContinu';
import { usePosition } from '../stores/positionStore';

/** Pôle ① — ce qui se règle une fois : ses lieux, et le suivi continu. */
export function ReglagesPresenceEcran() {
  return (
    <EcranModale section="Présence" retour>
      <EnTete titre="Lieux et suivi" />
      <GardeModuleSensible module="presence">
        <Reglages />
      </GardeModuleSensible>
    </EcranModale>
  );
}

function Reglages() {
  const permission = usePosition((e) => e.permission);
  const relirePermission = usePosition((e) => e.relirePermission);
  const demander = usePosition((e) => e.demander);

  useEffect(() => {
    void relirePermission();
  }, [relirePermission]);

  // Sans localisation, les deux réglages n'ont rien à proposer : le dire vaut
  // mieux qu'une page blanche.
  if (permission !== 'accordee') {
    return (
      <Carte>
        <Texte variante="corpsDoux">
          {permission === 'jamais_demandee'
            ? 'Vos lieux et le suivi demandent la localisation.'
            : 'Localisation coupée. Elle se redonne dans les réglages du téléphone.'}
        </Texte>
        {permission === 'jamais_demandee' ? (
          <View style={styles.action}>
            <Bouton
              libelle="Autoriser la localisation"
              icone="map-pin"
              onPress={() => void demander()}
            />
          </View>
        ) : null}
      </Carte>
    );
  }

  return (
    <View style={styles.pile}>
      <LieuxFavoris />
      <SuiviContinu />
    </View>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  pile: { gap: espacements.md },
  action: { marginTop: espacements.lg },
}));
