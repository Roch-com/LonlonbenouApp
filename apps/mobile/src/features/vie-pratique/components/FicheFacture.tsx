import { useState } from 'react';
import {
  definitionDevise,
  definitionPeriodicite,
  montantLisible,
  prochaineEcheance,
} from '@lonlonbenu/shared';
import { FeuilleActions, Texte } from '@/components/ui';
import { dateLongue, jourLocal } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { useFacturesLisibles, useFinances } from '../stores/financesStore';
import { FormulaireFacture } from './FormulaireFacture';

/** La fiche d'une facture : corriger, arrêter ou reprendre, supprimer. */
export function FicheFacture({
  id,
  onFermer,
}: {
  id: string;
  onFermer: () => void;
}) {
  const [coupleId, moiId] = useIdentifiants();
  const facture = useFacturesLisibles().find((f) => f.id === id);
  const devise = definitionDevise(useFinances((e) => e.reglages.devise));
  const basculer = useFinances((e) => e.basculerFacture);
  const supprimer = useFinances((e) => e.supprimerFacture);
  const erreur = useFinances((e) => e.erreur);
  useErreurDeFeuille(useFinances((e) => e.oublierErreur));
  const [edition, setEdition] = useState(false);

  if (!facture) return null;
  const suivante = prochaineEcheance(facture, jourLocal());
  const montant = montantLisible(facture.contenu.montant, devise);
  const cadence = definitionPeriodicite(facture.periodicite).libelle.toLowerCase();

  return (
    <FeuilleActions
      visible
      onFermer={onFermer}
      titre={facture.contenu.libelle}
      sousTitre={`${montant} · ${cadence}`}
      erreur={erreur}
      titreFormulaire="Modifier la facture"
      formulaire={
        edition ? (
          <FormulaireFacture facture={facture} onFermer={() => setEdition(false)} />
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
        facture.arreteeLe
          ? {
              libelle: 'Reprendre',
              icone: 'play',
              onPress: () => basculer(coupleId, moiId, id, 'reprendre'),
            }
          : {
              libelle: 'Arrêter',
              icone: 'pause',
              onPress: () => basculer(coupleId, moiId, id, 'arreter'),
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
        {facture.arreteeLe
          ? `Arrêtée le ${dateLongue(facture.arreteeLe)}`
          : suivante
            ? `Prochaine le ${dateLongue(suivante)}`
            : 'Sans échéance'}
      </Texte>
    </FeuilleActions>
  );
}
