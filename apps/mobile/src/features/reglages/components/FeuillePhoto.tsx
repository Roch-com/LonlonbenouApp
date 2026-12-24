import { Alert, Platform } from 'react-native';
import { FeuilleModale, LigneMenu } from '@/components/ui';
import type { SourcePhoto } from '../services/portraits';

interface Props {
  visible: boolean;
  onFermer: () => void;
  titre: string;
  /** Une photo est déjà là : elle peut se retirer. */
  presente: boolean;
  onChoisir: (source: SourcePhoto) => void;
  onRetirer: () => void;
  /** Question posée avant de retirer, et ce qu'il en restera. */
  retrait: { question: string; suite: string };
  onVoir?: () => void;
}

/** Prendre, choisir, voir ou retirer : les mêmes gestes pour chaque photo. */
export function FeuillePhoto({
  visible,
  onFermer,
  titre,
  presente,
  onChoisir,
  onRetirer,
  retrait,
  onVoir,
}: Props) {
  /** iOS n'ouvre rien par-dessus une feuille qui se referme encore. */
  const ensuite = (suite: () => void) => {
    onFermer();
    setTimeout(suite, Platform.OS === 'ios' ? 450 : 50);
  };

  return (
    <FeuilleModale visible={visible} onFermer={onFermer} titre={titre}>
      {presente && onVoir ? (
        <LigneMenu
          icone="maximize-2"
          libelle="Voir en grand"
          onPress={() => ensuite(onVoir)}
        />
      ) : null}
      <LigneMenu
        icone="camera"
        libelle="Prendre une photo"
        onPress={() => ensuite(() => onChoisir('camera'))}
      />
      <LigneMenu
        icone="image"
        libelle="Choisir dans la galerie"
        onPress={() => ensuite(() => onChoisir('galerie'))}
      />
      {presente ? (
        <LigneMenu
          icone="trash-2"
          libelle="Supprimer la photo"
          grave
          onPress={() =>
            ensuite(() =>
              Alert.alert(retrait.question, retrait.suite, [
                { text: 'Annuler', style: 'cancel' },
                { text: 'Supprimer', style: 'destructive', onPress: onRetirer },
              ]),
            )
          }
        />
      ) : null}
    </FeuilleModale>
  );
}
