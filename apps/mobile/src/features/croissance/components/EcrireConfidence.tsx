import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GRATITUDES_SUGGEREES } from '@lonlonbenu/shared';
import { BoutonAjout } from '@/components/chrome';
import { Champ, FeuilleActions, Puce, type ActionFeuille } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useBrouillon } from '@/lib/brouillons';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { FormulaireFeuille } from '@/features/vie-pratique/components/FormulaireFeuille';
import {
  FormulaireLettre,
  LETTRE_VIDE,
  type SaisieLettre,
} from './FormulaireLettre';

interface Props {
  prenomAutre: string;
  /** Hors ligne, une lettre se commence ; un merci, lui, part tout de suite. */
  horsLigne: boolean;
  /** Rend faux si rien n'est parti : la saisie reste alors en place. */
  onRemercier: (texte: string) => Promise<boolean>;
  onCommencerLettre: (titre: string, texte: string) => void;
  erreur?: string | undefined;
}

/** Le « + » des confidences : un merci, ou une lettre. */
export function EcrireConfidence({
  prenomAutre,
  horsLigne,
  onRemercier,
  onCommencerLettre,
  erreur,
}: Props) {
  const [visible, setVisible] = useState(false);
  const [quoi, setQuoi] = useState<'merci' | 'lettre'>();
  const [merci, setMerci] = useState('');
  // Gardée au fil de la frappe : fermer l'application ne la perd pas.
  const moiId = useSessionServeur((e) => e.partenaireId) ?? '';
  const [titre, setTitre] = useBrouillon(`lettre.titre:${moiId}`);
  const [texte, setTexte] = useBrouillon(`lettre.texte:${moiId}`);
  const lettre: SaisieLettre = { titre, texte };
  const setLettre = (suite: SaisieLettre) => {
    setTitre(suite.titre);
    setTexte(suite.texte);
  };

  const fermer = () => setVisible(false);
  const garderLaLettre = () => {
    if (lettre.texte.trim()) onCommencerLettre(lettre.titre, lettre.texte);
    setLettre(LETTRE_VIDE);
  };

  const actions: ActionFeuille[] = [
    ...(horsLigne
      ? []
      : [
          {
            libelle: 'Dire merci',
            icone: 'heart' as const,
            onPress: () => {
              setQuoi('merci');
              return false;
            },
          },
        ]),
    {
      libelle: 'Écrire une lettre',
      icone: 'feather',
      onPress: () => {
        setQuoi('lettre');
        return false;
      },
    },
  ];

  const formulaire =
    quoi === 'merci' ? (
      <FormulaireFeuille
        libelle="Envoyer"
        complet={!!merci.trim() && !horsLigne}
        onValider={() => onRemercier(merci)}
        onFini={() => {
          setMerci('');
          fermer();
        }}
        onAnnuler={() => {
          setMerci('');
          fermer();
        }}
        erreur={erreur}
      >
        {/* Une amorce remplit le champ sans partir : un merci envoyé ne se
            reprend pas, il ne s'en va pas sur un effleurement. */}
        <View style={styles.amorces}>
          {GRATITUDES_SUGGEREES.map((suggestion) => (
            <Puce
              key={suggestion}
              libelle={suggestion}
              active={merci === suggestion}
              onPress={() => setMerci(suggestion)}
            />
          ))}
        </View>
        <Champ
          etiquette="Votre merci"
          value={merci}
          onChangeText={setMerci}
          multiline
        />
      </FormulaireFeuille>
    ) : quoi === 'lettre' ? (
      <FormulaireLettre
        avecAmorces
        saisie={lettre}
        onChanger={setLettre}
        onEnregistrer={garderLaLettre}
        onFini={fermer}
        onAnnuler={() => {
          setLettre(LETTRE_VIDE);
          fermer();
        }}
      />
    ) : undefined;

  return (
    <>
      <BoutonAjout
        libelle="Dire merci ou écrire une lettre"
        onPress={() => {
          setQuoi(undefined);
          setVisible(true);
        }}
      />
      <FeuilleActions
        visible={visible}
        onFermer={() => {
          // Fermée d'un geste, une lettre commencée devient un brouillon.
          if (quoi === 'lettre') garderLaLettre();
          fermer();
        }}
        titre={`Pour ${prenomAutre}`}
        titreFormulaire={quoi === 'merci' ? 'Dire merci' : 'Nouvelle lettre'}
        actions={actions}
        formulaire={formulaire}
      />
    </>
  );
}

const styles = StyleSheet.create({
  amorces: { gap: espacements.xs, alignItems: 'flex-start' },
});
