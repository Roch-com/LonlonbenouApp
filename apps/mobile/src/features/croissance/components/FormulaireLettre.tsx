import { StyleSheet, View } from 'react-native';
import { AMORCES_LETTRE } from '@lonlonbenu/shared';
import { Champ, Puce, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { FormulaireFeuille } from '@/features/vie-pratique/components/FormulaireFeuille';

export interface SaisieLettre {
  titre: string;
  texte: string;
}

export const LETTRE_VIDE: SaisieLettre = { titre: '', texte: '' };

interface Props {
  /**
   * Tenue par l'écran, pas par le formulaire : une feuille fermée d'un geste
   * est démontée, et la lettre partirait avec elle.
   */
  saisie: SaisieLettre;
  onChanger: (saisie: SaisieLettre) => void;
  avecAmorces?: boolean;
  onEnregistrer: () => void;
  onFini: () => void;
  onAnnuler: () => void;
}

/** Le même formulaire pour commencer une lettre et pour la reprendre. */
export function FormulaireLettre({
  saisie,
  onChanger,
  avecAmorces,
  onEnregistrer,
  onFini,
  onAnnuler,
}: Props) {
  return (
    <FormulaireFeuille
      libelle="Garder en brouillon"
      complet={!!saisie.texte.trim()}
      onValider={async () => {
        onEnregistrer();
        return true;
      }}
      onFini={onFini}
      onAnnuler={onAnnuler}
    >
      <Texte variante="corpsDoux">Privé tant que vous ne l’envoyez pas.</Texte>
      {avecAmorces ? (
        <View style={styles.puces}>
          {AMORCES_LETTRE.map((amorce) => (
            <Puce
              key={amorce}
              libelle={amorce}
              active={saisie.titre === amorce}
              onPress={() => onChanger({ ...saisie, titre: amorce })}
            />
          ))}
        </View>
      ) : null}
      <Champ
        etiquette="Titre (facultatif)"
        value={saisie.titre}
        onChangeText={(titre) => onChanger({ ...saisie, titre })}
      />
      <Champ
        etiquette="Votre lettre"
        placeholder="Prenez le temps qu’il faut."
        value={saisie.texte}
        onChangeText={(texte) => onChanger({ ...saisie, texte })}
        multiline
        style={styles.zoneTexte}
      />
    </FormulaireFeuille>
  );
}

const styles = StyleSheet.create({
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
  zoneTexte: { minHeight: 140, textAlignVertical: 'top' },
});
