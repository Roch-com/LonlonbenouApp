import { useState } from 'react';
import type { Devise } from '@lonlonbenu/shared';
import { Champ } from '@/components/ui';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { lireMontant, montantEnSaisie } from '../services/montants';
import { useFinances } from '../stores/financesStore';
import { FormulaireFeuille } from './FormulaireFeuille';

interface Props {
  etiquette: string;
  actuel?: number | undefined;
  devise: Devise;
  onEnregistrer: (montant: number) => Promise<boolean>;
  onFermer: () => void;
}

/** Une somme, et rien d'autre : l'enveloppe d'un projet, le budget du mois. */
export function FormulaireMontant({
  etiquette,
  actuel,
  devise,
  onEnregistrer,
  onFermer,
}: Props) {
  const erreur = useFinances((e) => e.erreur);
  useErreurDeFeuille(useFinances((e) => e.oublierErreur));
  const [saisie, setSaisie] = useState(
    actuel ? montantEnSaisie(actuel, devise) : '',
  );
  const montant = lireMontant(saisie, devise);

  return (
    <FormulaireFeuille
      libelle="Enregistrer"
      complet={montant !== undefined}
      onValider={() => onEnregistrer(montant!)}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <Champ
        etiquette={`${etiquette} (${devise.symbole})`}
        value={saisie}
        onChangeText={setSaisie}
        keyboardType="decimal-pad"
      />
    </FormulaireFeuille>
  );
}
