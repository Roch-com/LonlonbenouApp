import { useState } from 'react';
import { definitionDevise, montantLisible } from '@lonlonbenu/shared';
import { FeuilleActions } from '@/components/ui';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { useBudgetDuMois, useFinances } from '../stores/financesStore';
import { FormulaireMontant } from './FormulaireMontant';

/** Le budget du mois : on le fixe, on le change, on le retire. */
export function FicheBudget({ onFermer }: { onFermer: () => void }) {
  const [coupleId, moiId] = useIdentifiants();
  const devise = definitionDevise(useFinances((e) => e.reglages.devise));
  const definir = useFinances((e) => e.definirBudgetDuMois);
  const erreur = useFinances((e) => e.erreur);
  const budget = useBudgetDuMois();
  useErreurDeFeuille(useFinances((e) => e.oublierErreur));
  // Rien à montrer tant qu'il n'existe pas : on arrive droit sur le montant.
  // `useBudgetDuMois` ne le connaît qu'une fois la clé dérivée, après le rendu.
  const existe = useFinances((e) => !!e.reglages.budgetScelle);
  const [edition, setEdition] = useState(!existe);

  return (
    <FeuilleActions
      visible
      onFermer={onFermer}
      titre="Budget du mois"
      {...(budget ? { sousTitre: montantLisible(budget, devise) } : {})}
      erreur={erreur}
      titreFormulaire="Budget du mois"
      formulaire={
        edition ? (
          <FormulaireMontant
            etiquette="Pour chaque mois"
            actuel={budget}
            devise={devise}
            onEnregistrer={(montant) => definir(coupleId, moiId, montant)}
            onFermer={onFermer}
          />
        ) : undefined
      }
      actions={[
        {
          libelle: 'Modifier',
          icone: 'edit-2',
          onPress: () => {
            setEdition(true);
            return false;
          },
        },
        {
          libelle: 'Retirer',
          icone: 'trash-2',
          grave: true,
          question: 'Retirer le budget du mois ?',
          consequence: 'Les dépenses notées restent.',
          onPress: () => definir(coupleId, moiId, undefined),
        },
      ]}
    />
  );
}
