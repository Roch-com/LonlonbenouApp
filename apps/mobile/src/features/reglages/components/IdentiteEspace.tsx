import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import {
  LONGUEUR_MAX_NOM_ESPACE,
  NOM_ESPACE_PAR_DEFAUT,
  type Theme,
} from '@lonlonbenu/shared';
import { Bouton, Champ, ChampDate, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { dateLongue } from '@/lib/temps';
import { useSessionServeur } from '../stores/sessionServeurStore';
import { GroupeReglages, LigneReglage } from './LigneReglage';

type Champs = 'nom' | 'date';

/**
 * Le nom de l'espace et la date du couple (§8.18), modifiables sur place.
 *
 * Le nom n'est jamais fabriqué : « Rochaelle » est un mot-valise que
 * Rochambeau et Gaëlle ont choisi, et le composer à leur place déciderait de
 * la façon dont ils se nomment. La date, elle, vaut au départ le jour de
 * l'appairage, mais un couple ne commence pas le jour où il installe une
 * application.
 *
 * Chacun peut changer les deux sans l'accord de l'autre : ce sont des données
 * communes, et valider à deux une faute de saisie serait de la cérémonie.
 */
export function IdentiteEspace() {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const nomEspace = useSessionServeur((e) => e.nomEspace);
  const depuis = useSessionServeur((e) => e.depuis);
  const renommer = useSessionServeur((e) => e.renommerLEspace);
  const corrigerLaDate = useSessionServeur((e) => e.corrigerLaDate);

  const [ouvert, setOuvert] = useState<Champs>();
  const [saisie, setSaisie] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();

  if (!coupleId) return null;

  // La saisie part de la valeur du moment : l'autre a pu la changer depuis.
  const ouvrir = (champ: Champs) => {
    setSaisie((champ === 'nom' ? nomEspace : depuis) ?? '');
    setErreur(undefined);
    setOuvert(champ);
  };

  const enregistrer = async () => {
    setEnCours(true);
    setErreur(undefined);
    const ok = await (ouvert === 'nom' ? renommer(saisie) : corrigerLaDate(saisie));
    setEnCours(false);
    if (ok) setOuvert(undefined);
    else setErreur(useSessionServeur.getState().erreur);
  };

  const edition = (champ: ReactNode) => (
    <View style={styles.edition}>
      {champ}
      <Bouton
        libelle="Enregistrer"
        enCours={enCours}
        disabled={ouvert === 'date' && !saisie}
        onPress={() => void enregistrer()}
      />
      <Bouton
        libelle="Annuler"
        ton="discret"
        disabled={enCours}
        onPress={() => setOuvert(undefined)}
      />
    </View>
  );

  return (
    <GroupeReglages>
      {ouvert === 'nom' ? (
        edition(
          <>
            <Champ
              etiquette="Comment vous appelez-vous, à deux ?"
              placeholder="Rochaelle, Chez nous…"
              value={saisie}
              onChangeText={setSaisie}
              maxLength={LONGUEUR_MAX_NOM_ESPACE}
              {...(erreur ? { erreur } : {})}
            />
            <Texte variante="meta">
              Laissez vide pour revenir à « {NOM_ESPACE_PAR_DEFAUT} ».
            </Texte>
          </>,
        )
      ) : (
        <LigneReglage
          icone="edit-2"
          libelle="Nom de l’espace"
          detail={nomEspace ?? NOM_ESPACE_PAR_DEFAUT}
          onPress={() => ouvrir('nom')}
        />
      )}
      {ouvert === 'date' ? (
        edition(
          <ChampDate
            etiquette="Date d’origine"
            valeur={saisie}
            onChanger={setSaisie}
            placeholder="Choisir la date"
            // Un couple n'a pas commencé demain.
            maximum={new Date()}
            {...(erreur ? { erreur } : {})}
          />,
        )
      ) : (
        <LigneReglage
          icone="calendar"
          libelle="Ensemble depuis"
          detail={depuis ? `Le ${dateLongue(depuis)}` : 'Aucune date'}
          onPress={() => ouvrir('date')}
        />
      )}
    </GroupeReglages>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  edition: { gap: espacements.sm, padding: espacements.xs },
}));
