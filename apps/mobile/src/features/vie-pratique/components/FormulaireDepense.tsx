import { useState } from 'react';
import {
  CATEGORIES_DEPENSE,
  definitionDevise,
  estJourCivil,
  type CategorieDepense,
  type Depense,
} from '@lonlonbenu/shared';
import { Champ, ChampDate } from '@/components/ui';
import { jourLocal } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import { lireMontant, montantEnSaisie } from '../services/montants';
import { useFinances } from '../stores/financesStore';
import { useViePratique } from '../stores/viePratiqueStore';
import { ChoixPuces } from './ChoixPuces';
import { FormulaireFeuille } from './FormulaireFeuille';

interface Props {
  /** Absente : on en note une. */
  depense?: Depense;
  onFermer: () => void;
}

/** Noter ou corriger une dépense commune. Scellée avant de partir. */
export function FormulaireDepense({ depense, onFermer }: Props) {
  const [coupleId, moiId] = useIdentifiants();
  const { moi, tous } = usePersonnes();
  const devise = definitionDevise(useFinances((e) => e.reglages.devise));
  const ajouter = useFinances((e) => e.ajouter);
  const modifier = useFinances((e) => e.modifier);
  const erreur = useFinances((e) => e.erreur);
  const projets = useViePratique((e) => e.projets);
  useErreurDeFeuille(useFinances((e) => e.oublierErreur));

  const [libelle, setLibelle] = useState(depense?.libelle ?? '');
  const [saisie, setSaisie] = useState(
    depense ? montantEnSaisie(depense.montant, devise) : '',
  );
  const [jour, setJour] = useState(depense?.jour ?? jourLocal());
  const [categorie, setCategorie] = useState<CategorieDepense>(
    depense?.categorie ?? 'courses',
  );
  const [payePar, setPayePar] = useState(depense?.payePar ?? moi.id);
  const [projetId, setProjetId] = useState<string | undefined>(depense?.projetId);

  const montant = lireMontant(saisie, devise);
  // Un projet rangé depuis reste proposé s'il est déjà celui de la dépense.
  const rattachables = projets.filter((p) => !p.archiveLe || p.id === projetId);

  const valider = () => {
    const contenu = {
      libelle: libelle.trim(),
      montant: montant!,
      categorie,
      payePar,
      ...(projetId ? { projetId } : {}),
    };
    return depense
      ? modifier(coupleId, moiId, depense.id, jour, contenu)
      : ajouter(coupleId, moiId, jour, contenu);
  };

  return (
    <FormulaireFeuille
      libelle={depense ? 'Enregistrer' : 'Noter cette dépense'}
      complet={!!libelle.trim() && montant !== undefined && estJourCivil(jour)}
      onValider={valider}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <Champ etiquette="Quoi ?" value={libelle} onChangeText={setLibelle} />
      <Champ
        etiquette={`Combien ? (${devise.symbole})`}
        value={saisie}
        onChangeText={setSaisie}
        keyboardType="decimal-pad"
      />
      <ChampDate
        etiquette="Quand ?"
        valeur={jour}
        onChanger={setJour}
        maximum={new Date()}
      />
      <ChoixPuces
        etiquette="Qui a payé ?"
        options={tous.map((p) => ({ code: p.id, libelle: p.prenom }))}
        valeur={payePar}
        onChoisir={setPayePar}
      />
      <ChoixPuces
        etiquette="Catégorie"
        options={CATEGORIES_DEPENSE}
        valeur={categorie}
        onChoisir={setCategorie}
      />
      {rattachables.length > 0 ? (
        <ChoixPuces
          etiquette="Pour un projet ?"
          options={[
            { code: undefined as string | undefined, libelle: 'Aucun' },
            ...rattachables.map((p) => ({ code: p.id, libelle: p.titre })),
          ]}
          valeur={projetId}
          onChoisir={setProjetId}
        />
      ) : null}
    </FormulaireFeuille>
  );
}
