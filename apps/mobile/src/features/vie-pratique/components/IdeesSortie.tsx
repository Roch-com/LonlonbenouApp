import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  definitionCategorieSortie,
  LIBELLES_BUDGET,
  LIBELLES_DUREE,
  LIBELLES_ENERGIE,
  suggestions,
  type Duree,
  type Energie,
  type IdeeSortie,
  type NiveauBudget,
} from '@lonlonbenu/shared';
import { Bouton } from '@/components/ui';
import { espacements } from '@/design/theme';
import { ChoixPuces } from './ChoixPuces';
import { Entree } from './Entree';

const enOptions = <T extends string>(libelles: Record<T, string>) =>
  (Object.keys(libelles) as T[]).map((code) => ({
    code: code as T | undefined,
    libelle: libelles[code],
  }));

const BUDGETS = enOptions<NiveauBudget>(LIBELLES_BUDGET);
const DUREES = enOptions<Duree>(LIBELLES_DUREE);
const ENERGIES = enOptions<Energie>(LIBELLES_ENERGIE);

interface Props {
  /** Titres déjà posés ou vécus : ils passent après. */
  dejaVus: readonly string[];
  onChoisir: (idee: IdeeSortie) => void;
}

/** Le catalogue d'idées, filtré par budget, durée et énergie (§8.12). */
export function IdeesSortie({ dejaVus, onChoisir }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const [budget, setBudget] = useState<NiveauBudget>();
  const [duree, setDuree] = useState<Duree>();
  const [energie, setEnergie] = useState<Energie>();

  if (!ouvert) {
    return (
      <Bouton
        libelle="Trouver une idée"
        ton="secondaire"
        onPress={() => setOuvert(true)}
      />
    );
  }

  const idees = suggestions(
    {
      dejaVus,
      ...(budget ? { budget } : {}),
      ...(duree ? { duree } : {}),
      ...(energie ? { energie } : {}),
    },
    4,
  );

  return (
    <View style={styles.bloc}>
      <ChoixPuces
        etiquette="Budget"
        options={BUDGETS}
        valeur={budget}
        onChoisir={(code) => setBudget((b) => (b === code ? undefined : code))}
      />
      <ChoixPuces
        etiquette="Durée"
        options={DUREES}
        valeur={duree}
        onChoisir={(code) => setDuree((d) => (d === code ? undefined : code))}
      />
      <ChoixPuces
        etiquette="Énergie"
        options={ENERGIES}
        valeur={energie}
        onChoisir={(code) => setEnergie((e) => (e === code ? undefined : code))}
      />
      {idees.map((idee) => (
        <Entree
          key={idee.id}
          emoji={definitionCategorieSortie(idee.categorie).emoji}
          titre={idee.titre}
          detail={idee.detail}
          onOuvrir={() => {
            onChoisir(idee);
            setOuvert(false);
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ bloc: { gap: espacements.md } });
