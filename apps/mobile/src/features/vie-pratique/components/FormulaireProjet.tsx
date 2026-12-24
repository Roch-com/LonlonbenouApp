import { useState } from 'react';
import {
  ajouterJours,
  CATEGORIES_PROJET,
  encoreSecret,
  estJourCivil,
  PROJETS_SUGGERES,
  type CategorieProjet,
  type Projet,
} from '@lonlonbenu/shared';
import { Champ, ChampDate } from '@/components/ui';
import { jourLocal } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import { useViePratique } from '../stores/viePratiqueStore';
import { ChoixPuces } from './ChoixPuces';
import { DateFacultative } from './DateFacultative';
import { FormulaireFeuille } from './FormulaireFeuille';

const SUGGESTIONS = PROJETS_SUGGERES.map((s) => ({
  code: s.titre,
  libelle: s.titre,
}));

interface Props {
  /** Absent : on en crée un. */
  projet?: Projet;
  onFermer: () => void;
}

/** Créer ou corriger un projet, surprise comprise (§8.10). */
export function FormulaireProjet({ projet, onFermer }: Props) {
  const [coupleId, moiId] = useIdentifiants();
  const { autre } = usePersonnes();
  const creer = useViePratique((e) => e.creerProjet);
  const modifier = useViePratique((e) => e.modifierProjet);
  const erreur = useViePratique((e) => e.erreur);
  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));

  // Un projet déjà commun ne redevient pas secret : le cacher après coup ne
  // serait plus une surprise.
  const [secretAuDepart] = useState(() => !!projet && encoreSecret(projet));
  const peutEtreSurprise = !projet || secretAuDepart;

  const [titre, setTitre] = useState(projet?.titre ?? '');
  const [categorie, setCategorie] = useState<CategorieProjet | undefined>(
    projet?.categorie,
  );
  const [intention, setIntention] = useState(projet?.intention ?? '');
  const [echeance, setEcheance] = useState(projet?.echeance ?? '');
  const [surprise, setSurprise] = useState(secretAuDepart);
  const [revelerLe, setRevelerLe] = useState(
    secretAuDepart ? (projet?.revelerLe ?? '') : '',
  );

  const demain = ajouterJours(jourLocal(), 1);
  const dateSurprise = estJourCivil(revelerLe) && revelerLe >= demain;
  const complet = !!titre.trim() && (!surprise || dateSurprise);

  const valider = () => {
    const saisie = {
      titre,
      categorie: categorie ?? null,
      intention: intention.trim() || null,
      echeance: echeance || null,
      revelerLe: peutEtreSurprise
        ? surprise
          ? revelerLe
          : null
        : (projet?.revelerLe ?? null),
    };
    return projet
      ? modifier(coupleId, moiId, projet.id, saisie)
      : creer(coupleId, moiId, saisie);
  };

  return (
    <FormulaireFeuille
      libelle={
        !projet
          ? 'Créer le projet'
          : secretAuDepart && !surprise
            ? `Enregistrer et montrer à ${autre.prenom}`
            : 'Enregistrer'
      }
      complet={complet}
      onValider={valider}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      {!projet ? (
        <ChoixPuces
          options={SUGGESTIONS}
          valeur={titre}
          onChoisir={(choisi) => {
            setTitre(choisi);
            setIntention(
              PROJETS_SUGGERES.find((s) => s.titre === choisi)?.intention ?? '',
            );
          }}
        />
      ) : null}
      <Champ etiquette="Le projet" value={titre} onChangeText={setTitre} />
      <ChoixPuces
        etiquette="Ranger dans (facultatif)"
        options={CATEGORIES_PROJET}
        valeur={categorie}
        onChoisir={(code) => setCategorie((c) => (c === code ? undefined : code))}
      />
      <Champ
        etiquette="Pourquoi il compte (facultatif)"
        value={intention}
        onChangeText={setIntention}
        multiline
      />
      <DateFacultative
        etiquette="Échéance (facultatif)"
        placeholder="Sans échéance"
        valeur={echeance}
        onChanger={setEcheance}
      />
      {peutEtreSurprise ? (
        <ChoixPuces
          etiquette="Pour qui ?"
          options={[
            { code: 'deux', libelle: 'Visible de nous deux' },
            { code: 'surprise', libelle: `Une surprise pour ${autre.prenom}` },
          ]}
          valeur={surprise ? 'surprise' : 'deux'}
          onChoisir={(code) => setSurprise(code === 'surprise')}
        />
      ) : null}
      {peutEtreSurprise && surprise ? (
        <ChampDate
          etiquette="Dévoiler le"
          valeur={revelerLe}
          onChanger={setRevelerLe}
          minimum={new Date(`${demain}T12:00:00`)}
          {...(revelerLe && !dateSurprise
            ? { erreur: 'Choisissez une date à venir.' }
            : {})}
        />
      ) : null}
    </FormulaireFeuille>
  );
}
