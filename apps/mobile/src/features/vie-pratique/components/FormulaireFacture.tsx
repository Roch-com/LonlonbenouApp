import { useState } from 'react';
import {
  definitionDevise,
  estJourCivil,
  PERIODICITES,
  prochaineEcheance,
  type Facture,
  type Periodicite,
} from '@lonlonbenu/shared';
import { Champ, ChampDate } from '@/components/ui';
import { jourLocal } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { lireMontant, montantEnSaisie } from '../services/montants';
import { useFinances } from '../stores/financesStore';
import { ChoixPuces } from './ChoixPuces';
import { FormulaireFeuille } from './FormulaireFeuille';

interface Props {
  /** Absente : on en ajoute une. */
  facture?: Facture;
  onFermer: () => void;
}

/** Ajouter ou corriger une facture qui revient. */
export function FormulaireFacture({ facture, onFermer }: Props) {
  const [coupleId, moiId] = useIdentifiants();
  const devise = definitionDevise(useFinances((e) => e.reglages.devise));
  const ajouter = useFinances((e) => e.ajouterFacture);
  const modifier = useFinances((e) => e.modifierFacture);
  const erreur = useFinances((e) => e.erreur);
  useErreurDeFeuille(useFinances((e) => e.oublierErreur));

  const [libelle, setLibelle] = useState(facture?.contenu.libelle ?? '');
  const [saisie, setSaisie] = useState(
    facture ? montantEnSaisie(facture.contenu.montant, devise) : '',
  );
  const [prochaine] = useState(() =>
    facture
      ? (prochaineEcheance(facture, jourLocal()) ?? facture.premiereEcheance)
      : jourLocal(),
  );
  const [echeance, setEcheance] = useState(prochaine);
  const [periodicite, setPeriodicite] = useState<Periodicite>(
    facture?.periodicite ?? 'mensuelle',
  );
  const montant = lireMontant(saisie, devise);

  const valider = () => {
    const contenu = { libelle: libelle.trim(), montant: montant! };
    // Rien de changé à l'échéancier : la première date reste. Un loyer du 31
    // affiché au 28 février deviendrait sinon un loyer du 28.
    const depart =
      facture && echeance === prochaine && periodicite === facture.periodicite
        ? facture.premiereEcheance
        : echeance;
    return facture
      ? modifier(coupleId, moiId, facture.id, depart, periodicite, contenu)
      : ajouter(coupleId, moiId, depart, periodicite, contenu);
  };

  return (
    <FormulaireFeuille
      libelle={facture ? 'Enregistrer' : 'Ajouter cette facture'}
      complet={!!libelle.trim() && montant !== undefined && estJourCivil(echeance)}
      onValider={valider}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <Champ
        etiquette="Ce que c’est"
        placeholder="Loyer, électricité…"
        value={libelle}
        onChangeText={setLibelle}
      />
      <Champ
        etiquette={`Montant (${devise.symbole})`}
        value={saisie}
        onChangeText={setSaisie}
        keyboardType="decimal-pad"
      />
      <ChampDate
        etiquette="Prochaine échéance"
        valeur={echeance}
        onChanger={setEcheance}
      />
      <ChoixPuces
        etiquette="Revient"
        options={PERIODICITES}
        valeur={periodicite}
        onChoisir={setPeriodicite}
      />
    </FormulaireFeuille>
  );
}
