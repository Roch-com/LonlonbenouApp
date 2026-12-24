import { View } from 'react-native';
import type { AccordDemande, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';

interface Props {
  demande: AccordDemande;
  moiId?: string;
  prenomAutre: string;
  /** Ce qui est proposé, à l'infinitif : « supprimer cet axe ». */
  quoi: string;
  onAccepter: () => void;
  /** Renoncer à sa proposition, ou décliner celle de l'autre. */
  onGarder: () => void;
  desactive?: boolean;
}

/**
 * Effacer ce que les deux ont écrit se décide à deux. La demande attend ici,
 * sans notification : décliner n'a pas à se justifier.
 */
export function PropositionEnAttente({
  demande,
  moiId,
  prenomAutre,
  quoi,
  onAccepter,
  onGarder,
  desactive,
}: Props) {
  const deMoi = demande.par === moiId;
  return (
    <View style={styles.bloc}>
      <Texte variante="petit">
        {deMoi
          ? `Vous avez proposé de ${quoi}. ${prenomAutre} peut accepter.`
          : `${prenomAutre} propose de ${quoi}. Vos deux textes seront effacés.`}
      </Texte>
      {deMoi ? null : (
        <Bouton
          libelle="Accepter"
          ton="secondaire"
          disabled={desactive}
          onPress={onAccepter}
        />
      )}
      <Bouton
        libelle={deMoi ? 'Annuler ma proposition' : 'Garder'}
        ton="discret"
        disabled={desactive}
        onPress={onGarder}
      />
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bloc: {
    marginTop: espacements.md,
    padding: espacements.md,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
    gap: espacements.xs,
  },
}));
