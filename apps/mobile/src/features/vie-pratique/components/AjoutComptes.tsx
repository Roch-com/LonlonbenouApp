import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FeuilleModale } from '@/components/ui';
import { espacements } from '@/design/theme';
import { ChoixPuces } from './ChoixPuces';
import { FormulaireDepense } from './FormulaireDepense';
import { FormulaireFacture } from './FormulaireFacture';

export type SorteAjout = 'depense' | 'facture';

const SORTES: readonly { code: SorteAjout; libelle: string }[] = [
  { code: 'depense', libelle: 'Une dépense' },
  { code: 'facture', libelle: 'Une facture qui revient' },
];

/** Un seul « + » par écran : la feuille demande ce qu'on ajoute. */
export function AjoutComptes({
  depart,
  onFermer,
}: {
  depart: SorteAjout;
  onFermer: () => void;
}) {
  const [sorte, setSorte] = useState(depart);
  return (
    <FeuilleModale visible onFermer={onFermer} titre="Ajouter à nos comptes">
      <View style={styles.contenu}>
        <ChoixPuces options={SORTES} valeur={sorte} onChoisir={setSorte} />
        {sorte === 'depense' ? (
          <FormulaireDepense onFermer={onFermer} />
        ) : (
          <FormulaireFacture onFermer={onFermer} />
        )}
      </View>
    </FeuilleModale>
  );
}

const styles = StyleSheet.create({ contenu: { gap: espacements.md } });
