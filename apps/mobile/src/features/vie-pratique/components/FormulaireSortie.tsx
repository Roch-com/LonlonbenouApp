import { useState } from 'react';
import {
  CATEGORIES_SORTIE,
  estJourCivil,
  type CategorieSortie,
  type Initiative,
} from '@lonlonbenu/shared';
import { Champ, ChampDate } from '@/components/ui';
import { jourLocal } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { useViePratique } from '../stores/viePratiqueStore';
import { ChoixPuces } from './ChoixPuces';
import { FormulaireFeuille } from './FormulaireFeuille';
import { IdeesSortie } from './IdeesSortie';

interface Props {
  /** Absente : on pose une envie. */
  sortie?: Initiative;
  onFermer: () => void;
}

/** Poser une envie, ou la corriger ; vécue, son jour et son mot aussi. */
export function FormulaireSortie({ sortie, onFermer }: Props) {
  const [coupleId, moiId] = useIdentifiants();
  const initiatives = useViePratique((e) => e.initiatives);
  const proposer = useViePratique((e) => e.proposerInitiative);
  const corriger = useViePratique((e) => e.corrigerInitiative);
  const erreur = useViePratique((e) => e.erreur);
  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));

  const vecue = sortie?.etat === 'vecue';
  const [jourInitial] = useState(() => jourVecu(sortie?.vecueLe));
  const [titre, setTitre] = useState(sortie?.titre ?? '');
  const [categorie, setCategorie] = useState<CategorieSortie>(
    sortie?.categorie ?? 'restaurant',
  );
  const [jour, setJour] = useState(jourInitial);
  const [mot, setMot] = useState(sortie?.souvenir ?? '');

  const valider = () =>
    sortie
      ? corriger(coupleId, moiId, sortie.id, {
          titre,
          categorie,
          ...(vecue ? { souvenir: mot.trim() || null } : {}),
          ...(vecue && jour !== jourInitial ? { vecueLe: jour } : {}),
        })
      : proposer(coupleId, moiId, titre, categorie);

  return (
    <FormulaireFeuille
      libelle={sortie ? 'Enregistrer' : 'Ajouter à nos envies'}
      complet={!!titre.trim() && (!vecue || estJourCivil(jour))}
      onValider={valider}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <Champ etiquette="Quoi ?" value={titre} onChangeText={setTitre} />
      <ChoixPuces
        options={CATEGORIES_SORTIE}
        valeur={categorie}
        onChoisir={setCategorie}
      />
      {vecue ? (
        <>
          <ChampDate
            etiquette="Quand ?"
            valeur={jour}
            onChanger={setJour}
            maximum={new Date()}
          />
          <Champ
            etiquette="Un mot pour le journal (facultatif)"
            value={mot}
            onChangeText={setMot}
            multiline
          />
        </>
      ) : null}
      {!sortie ? (
        <IdeesSortie
          dejaVus={initiatives.map((i) => i.titre)}
          onChoisir={(idee) => {
            setTitre(idee.titre);
            setCategorie(idee.categorie);
          }}
        />
      ) : null}
    </FormulaireFeuille>
  );
}

/** Un instant se lit au jour du téléphone ; un jour corrigé est déjà un jour. */
function jourVecu(vecueLe: string | undefined): string {
  if (!vecueLe) return '';
  return estJourCivil(vecueLe) ? vecueLe : jourLocal(new Date(vecueLe));
}
