import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import {
  ajouterJours,
  CATEGORIES_EVENEMENT,
  DELAIS_RAPPEL,
  estJourCivil,
  horodatage,
  REPETITIONS,
  type CategorieEvenement,
  type Evenement,
  type Repetition,
} from '@lonlonbenu/shared';
import { Champ, ChampDate, Texte } from '@/components/ui';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements } from '@/design/theme';
import { jourLocal } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { useViePratique } from '../stores/viePratiqueStore';
import { ChoixPuces } from './ChoixPuces';
import { DateFacultative } from './DateFacultative';
import { FormulaireFeuille } from './FormulaireFeuille';

const RAPPELS = [
  ...DELAIS_RAPPEL.map((d) => ({
    code: d.heures as number | undefined,
    libelle: d.libelle,
  })),
  { code: undefined, libelle: 'Aucun' },
];

const RETOURS: readonly { code: Repetition | undefined; libelle: string }[] = [
  { code: undefined, libelle: 'Une fois' },
  ...REPETITIONS,
];

/** Jour et heure du téléphone. Vides si l'horodatage est illisible. */
function lireInstant(iso: string | undefined): { jour: string; heure: string } {
  const jour = iso?.slice(0, 10) ?? '';
  const instant = new Date(iso ?? '');
  if (Number.isNaN(instant.getTime())) {
    return { jour: estJourCivil(jour) ? jour : '', heure: '' };
  }
  const deux = (n: number) => String(n).padStart(2, '0');
  return {
    jour: jourLocal(instant),
    heure: `${deux(instant.getHours())}:${deux(instant.getMinutes())}`,
  };
}

interface Props {
  /** Absent : on en crée un. */
  evenement?: Evenement;
  /** Corriger cette seule date d'une série, et pas les autres. */
  seulementLe?: string | undefined;
  onFermer: () => void;
  /** Une fois enregistré, si ce n'est pas la même chose que fermer. */
  onEnregistre?: (() => void) | undefined;
}

/** Créer ou corriger un événement : les mêmes champs, dans le même ordre. */
export function FormulaireEvenement({
  evenement,
  seulementLe,
  onFermer,
  onEnregistre = onFermer,
}: Props) {
  const colors = useCouleurs();
  const [coupleId, moiId] = useIdentifiants();
  const ajouter = useViePratique((e) => e.ajouterEvenement);
  const modifier = useViePratique((e) => e.modifierEvenement);
  const modifierUneDate = useViePratique((e) => e.modifierUneDate);
  const erreur = useViePratique((e) => e.erreur);
  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));

  const [titre, setTitre] = useState(evenement?.titre ?? '');
  const [categorie, setCategorie] = useState<CategorieEvenement>(
    evenement?.categorie ?? 'a_deux',
  );
  const [journeeEntiere, setJourneeEntiere] = useState(
    evenement?.journeeEntiere ?? false,
  );
  const [debut] = useState(() =>
    evenement?.journeeEntiere
      ? { jour: evenement.debut.slice(0, 10), heure: '' }
      : lireInstant(evenement?.debut),
  );
  const [jour, setJour] = useState(debut.jour);
  const [heure, setHeure] = useState(debut.heure || '19:00');
  const [finJour, setFinJour] = useState(
    evenement?.journeeEntiere ? (evenement.fin?.slice(0, 10) ?? '') : '',
  );
  const [finInitiale] = useState(
    evenement && !evenement.journeeEntiere ? lireInstant(evenement.fin).heure : '',
  );
  const [finHeure, setFinHeure] = useState(finInitiale);
  const [lieu, setLieu] = useState(evenement?.lieu ?? '');
  const [note, setNote] = useState(evenement?.note ?? '');
  const [rappelHeures, setRappelHeures] = useState<number | undefined>(
    evenement ? evenement.rappelHeures : 24,
  );
  const [repetition, setRepetition] = useState<Repetition | undefined>(
    evenement?.repetition,
  );

  const finAvantDebut = journeeEntiere && !!finJour && !!jour && finJour < jour;
  const complet = !!titre.trim() && estJourCivil(jour) && !finAvantDebut;

  const valider = () => {
    // Une fin plus tôt que le début, c'est une soirée qui passe minuit.
    const jourDeFin = finHeure > heure ? jour : ajouterJours(jour, 1);
    // Une fin posée plusieurs jours plus tard ne se perd pas en corrigeant le titre.
    const horaireIntact =
      jour === debut.jour && heure === debut.heure && finHeure === finInitiale;
    const brouillon = {
      titre,
      categorie,
      debut: journeeEntiere ? jour : horodatage(jour, heure)!,
      fin: journeeEntiere
        ? finJour || undefined
        : !finHeure
          ? undefined
          : horaireIntact
            ? evenement?.fin
            : horodatage(jourDeFin, finHeure),
      journeeEntiere,
      lieu,
      note,
      rappelHeures,
      repetition,
    };
    if (evenement && seulementLe) {
      return modifierUneDate(coupleId, moiId, evenement.id, seulementLe, {
        ...brouillon,
        repetition: undefined,
      });
    }
    return evenement
      ? modifier(coupleId, moiId, evenement.id, brouillon)
      : ajouter(coupleId, moiId, brouillon);
  };

  return (
    <FormulaireFeuille
      libelle={evenement ? 'Enregistrer' : 'Ajouter à notre agenda'}
      complet={complet}
      onValider={valider}
      onFini={onEnregistre}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <Champ etiquette="Quoi ?" value={titre} onChangeText={setTitre} />
      <ChoixPuces
        options={CATEGORIES_EVENEMENT}
        valeur={categorie}
        onChoisir={setCategorie}
      />
      <ChampDate etiquette="Quand ?" valeur={jour} onChanger={setJour} />

      <View style={styles.ligne}>
        <Texte variante="corps" style={styles.ligneTexte}>
          Toute la journée
        </Texte>
        <Switch
          value={journeeEntiere}
          onValueChange={setJourneeEntiere}
          trackColor={{ true: colors.accentDoux, false: colors.fondNuance }}
          thumbColor={journeeEntiere ? colors.accent : undefined}
          accessibilityLabel="Toute la journée"
        />
      </View>

      {journeeEntiere ? (
        <DateFacultative
          etiquette="Jusqu’au (facultatif)"
          placeholder="Un seul jour"
          valeur={finJour}
          onChanger={setFinJour}
          {...(finAvantDebut ? { erreur: 'La fin précède le début.' } : {})}
        />
      ) : (
        <>
          <ChampDate
            etiquette="À quelle heure ?"
            mode="heure"
            valeur={heure}
            onChanger={setHeure}
          />
          <DateFacultative
            etiquette="Jusqu’à (facultatif)"
            mode="heure"
            placeholder="Sans heure de fin"
            valeur={finHeure}
            onChanger={setFinHeure}
          />
        </>
      )}

      <Champ etiquette="Où ? (facultatif)" value={lieu} onChangeText={setLieu} />
      <Champ
        etiquette="Note (facultatif)"
        value={note}
        onChangeText={setNote}
        multiline
      />
      <ChoixPuces
        etiquette="Rappel"
        options={RAPPELS}
        valeur={rappelHeures}
        onChoisir={setRappelHeures}
      />
      {seulementLe ? null : (
        <ChoixPuces
          etiquette="Revient"
          options={RETOURS}
          valeur={repetition}
          onChoisir={setRepetition}
        />
      )}
    </FormulaireFeuille>
  );
}

const styles = StyleSheet.create({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.md,
    minHeight: chrome.toucheMin,
  },
  ligneTexte: { flex: 1 },
});
