import { useState } from 'react';
import type { NiveauImportance, ThemeAxe } from '@lonlonbenu/shared';
import { BoutonAjout } from '@/components/chrome';
import { FeuilleModale } from '@/components/ui';
import { FormulaireAxe } from './FormulaireAxe';

interface Props {
  prenomAutre: string;
  onOuvrir: (
    theme: ThemeAxe,
    titre: string,
    importance?: NiveauImportance,
  ) => Promise<boolean>;
  erreur?: string | undefined;
}

export function NouvelAxe({ prenomAutre, onOuvrir, erreur }: Props) {
  const [visible, setVisible] = useState(false);
  const fermer = () => setVisible(false);

  return (
    <>
      <BoutonAjout libelle="Ouvrir un axe" onPress={() => setVisible(true)} />
      <FeuilleModale
        visible={visible}
        onFermer={fermer}
        titre="Nouvel axe"
        sousTitre={`${prenomAutre} le verra et pourra y répondre.`}
      >
        <FormulaireAxe onValider={onOuvrir} onFermer={fermer} erreur={erreur} />
      </FeuilleModale>
    </>
  );
}
