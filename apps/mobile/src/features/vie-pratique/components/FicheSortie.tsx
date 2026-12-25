import { useState } from 'react';
import {
  definitionCategorieSortie,
  estJourCivil,
  type Initiative,
} from '@lonlonbenu/shared';
import {
  Champ,
  ChampDate,
  FeuilleActions,
  Texte,
  type ActionFeuille,
} from '@/components/ui';
import { dateLongue } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import { useViePratique } from '../stores/viePratiqueStore';
import { FormulaireFeuille } from './FormulaireFeuille';
import { FormulaireSortie } from './FormulaireSortie';

type Edition = 'modifier' | 'date' | 'vecue';

const TITRES: Record<Edition, string> = {
  modifier: 'Modifier la sortie',
  date: 'Choisir une date',
  vecue: 'On l’a fait',
};

/** La fiche d'une sortie : ses actions suivent son état. */
export function FicheSortie({
  id,
  onFermer,
}: {
  id: string;
  onFermer: () => void;
}) {
  const [coupleId, moiId] = useIdentifiants();
  const { prenomDe } = usePersonnes();
  const sortie = useViePratique((e) => e.initiatives.find((i) => i.id === id));
  const revenir = useViePratique((e) => e.revenirSurInitiative);
  const supprimer = useViePratique((e) => e.supprimerInitiative);
  const erreur = useViePratique((e) => e.erreur);
  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));
  const [edition, setEdition] = useState<Edition>();

  if (!sortie) return null;

  const editer = (quoi: Edition) => () => {
    setEdition(quoi);
    return false;
  };
  const finir = () => setEdition(undefined);
  const auteur = prenomDe(sortie.proposeePar);

  const propres: Record<Initiative['etat'], ActionFeuille[]> = {
    idee: [
      { libelle: 'Choisir une date', icone: 'calendar', onPress: editer('date') },
      { libelle: 'On l’a fait', icone: 'check', onPress: editer('vecue') },
    ],
    prevue: [
      { libelle: 'On l’a fait', icone: 'check', onPress: editer('vecue') },
      { libelle: 'Changer la date', icone: 'calendar', onPress: editer('date') },
      {
        libelle: 'Retirer la date',
        icone: 'x-circle',
        onPress: () => revenir(coupleId, moiId, id, 'deprogrammer'),
      },
    ],
    vecue: [
      {
        libelle: 'Ce n’était pas fait',
        icone: 'rotate-ccw',
        onPress: () => revenir(coupleId, moiId, id, 'rouvrir'),
      },
    ],
  };

  return (
    <FeuilleActions
      visible
      onFermer={onFermer}
      titre={sortie.titre}
      sousTitre={
        sortie.etat === 'vecue' && sortie.vecueLe
          ? `Vécue le ${dateLongue(sortie.vecueLe)}`
          : sortie.prevuePour
            ? `Prévue le ${dateLongue(sortie.prevuePour)}`
            : 'Sans date'
      }
      erreur={erreur}
      {...(edition ? { titreFormulaire: TITRES[edition] } : {})}
      formulaire={
        edition === 'modifier' ? (
          <FormulaireSortie sortie={sortie} onFermer={finir} />
        ) : edition === 'date' ? (
          <FormulaireDate sortie={sortie} onFermer={finir} />
        ) : edition === 'vecue' ? (
          <FormulaireVecue sortie={sortie} onFermer={finir} />
        ) : undefined
      }
      actions={[
        ...propres[sortie.etat],
        { libelle: 'Modifier', icone: 'edit-2', onPress: editer('modifier') },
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
          definitionCategorieSortie(sortie.categorie).libelle,
          auteur && `Proposée par ${auteur}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Texte>
      {sortie.souvenir ? (
        <Texte variante="corps">« {sortie.souvenir} »</Texte>
      ) : null}
    </FeuilleActions>
  );
}

interface PropsEtape {
  sortie: Initiative;
  onFermer: () => void;
}

function FormulaireDate({ sortie, onFermer }: PropsEtape) {
  const [coupleId, moiId] = useIdentifiants();
  const programmer = useViePratique((e) => e.programmerInitiative);
  const erreur = useViePratique((e) => e.erreur);
  const [jour, setJour] = useState(sortie.prevuePour ?? '');
  return (
    <FormulaireFeuille
      libelle="Enregistrer"
      complet={estJourCivil(jour)}
      onValider={() => programmer(coupleId, moiId, sortie.id, jour)}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <ChampDate etiquette="Quand ?" valeur={jour} onChanger={setJour} />
    </FormulaireFeuille>
  );
}

function FormulaireVecue({ sortie, onFermer }: PropsEtape) {
  const [coupleId, moiId] = useIdentifiants();
  const vivre = useViePratique((e) => e.vivreInitiative);
  const erreur = useViePratique((e) => e.erreur);
  const [mot, setMot] = useState(sortie.souvenir ?? '');
  return (
    <FormulaireFeuille
      libelle="Ajouter au journal"
      complet
      onValider={() => vivre(coupleId, moiId, sortie.id, mot)}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <Champ
        etiquette="Un mot (facultatif)"
        value={mot}
        onChangeText={setMot}
        multiline
      />
    </FormulaireFeuille>
  );
}
