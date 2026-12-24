import { useState } from 'react';
import type { Jalon } from '@lonlonbenu/shared';
import { Champ } from '@/components/ui';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import { useViePratique } from '../stores/viePratiqueStore';
import { ChoixPuces } from './ChoixPuces';
import { DateFacultative } from './DateFacultative';
import { FormulaireFeuille } from './FormulaireFeuille';

interface Props {
  projetId: string;
  /** Absente : on en ajoute une. */
  jalon?: Jalon;
  onFermer: () => void;
}

/** Une étape de projet, à l'un, à l'autre ou aux deux (§8.10). */
export function FormulaireJalon({ projetId, jalon, onFermer }: Props) {
  const [coupleId, moiId] = useIdentifiants();
  const { tous } = usePersonnes();
  const ajouter = useViePratique((e) => e.ajouterJalon);
  const modifier = useViePratique((e) => e.modifierJalon);
  const erreur = useViePratique((e) => e.erreur);
  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));

  const [titre, setTitre] = useState(jalon?.titre ?? '');
  const [echeance, setEcheance] = useState(jalon?.echeance ?? '');
  const [assigneA, setAssigneA] = useState<string | undefined>(jalon?.assigneA);

  const valider = () => {
    const saisie = {
      titre,
      echeance: echeance || null,
      assigneA: assigneA ?? null,
    };
    return jalon
      ? modifier(coupleId, moiId, projetId, jalon.id, saisie)
      : ajouter(coupleId, moiId, projetId, saisie);
  };

  return (
    <FormulaireFeuille
      libelle={jalon ? 'Enregistrer' : 'Ajouter cette étape'}
      complet={!!titre.trim()}
      onValider={valider}
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <Champ etiquette="L’étape" value={titre} onChangeText={setTitre} />
      <DateFacultative
        etiquette="Échéance (facultatif)"
        placeholder="Sans échéance"
        valeur={echeance}
        onChanger={setEcheance}
      />
      <ChoixPuces
        etiquette="Qui s’en occupe ?"
        options={[
          { code: undefined as string | undefined, libelle: 'À deux' },
          ...tous.map((p) => ({ code: p.id, libelle: p.prenom })),
        ]}
        valeur={assigneA}
        onChoisir={setAssigneA}
      />
    </FormulaireFeuille>
  );
}
