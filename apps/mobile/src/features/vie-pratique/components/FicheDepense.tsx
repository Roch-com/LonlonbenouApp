import { useState } from 'react';
import {
  definitionCategorieDepense,
  definitionDevise,
  montantLisible,
} from '@lonlonbenu/shared';
import { FeuilleActions, Texte } from '@/components/ui';
import { dateLongue } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import { useDepensesLisibles, useFinances } from '../stores/financesStore';
import { useViePratique } from '../stores/viePratiqueStore';
import { FormulaireDepense } from './FormulaireDepense';

/** La fiche d'une dépense : la corriger ou la supprimer. */
export function FicheDepense({
  id,
  onFermer,
}: {
  id: string;
  onFermer: () => void;
}) {
  const [coupleId, moiId] = useIdentifiants();
  const { prenomDe } = usePersonnes();
  const depense = useDepensesLisibles().find((d) => d.id === id);
  const devise = definitionDevise(useFinances((e) => e.reglages.devise));
  const supprimer = useFinances((e) => e.supprimer);
  const erreur = useFinances((e) => e.erreur);
  const projet = useViePratique((e) =>
    e.projets.find((p) => p.id === depense?.projetId),
  );
  useErreurDeFeuille(useFinances((e) => e.oublierErreur));
  const [edition, setEdition] = useState(false);

  if (!depense) return null;
  const payeur = prenomDe(depense.payePar);

  return (
    <FeuilleActions
      visible
      onFermer={onFermer}
      titre={depense.libelle}
      sousTitre={`${montantLisible(depense.montant, devise)} · ${dateLongue(depense.jour)}`}
      erreur={erreur}
      titreFormulaire="Modifier la dépense"
      formulaire={
        edition ? (
          <FormulaireDepense depense={depense} onFermer={() => setEdition(false)} />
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
          libelle: 'Supprimer',
          icone: 'trash-2',
          grave: true,
          annulable: true,
          onPress: () => supprimer(coupleId, moiId, id),
        },
      ]}
    >
      <Texte variante="petit">
        {[
          definitionCategorieDepense(depense.categorie).libelle,
          payeur && `Avancé par ${payeur}`,
          projet?.titre,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Texte>
    </FeuilleActions>
  );
}
