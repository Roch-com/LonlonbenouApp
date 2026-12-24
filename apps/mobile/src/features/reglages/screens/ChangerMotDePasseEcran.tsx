import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { LONGUEUR_MOT_DE_PASSE_MIN, type Theme } from '@lonlonbenu/shared';
import { Bouton, Carte, Champ, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { messageLisible } from '@/lib/api/erreurs';
import { changerLeMotDePasse } from '../api/gestionCompte.api';
import { usePush } from '../stores/pushStore';

/** Pôle ⑥ — changer son mot de passe en restant connecté. */
export function ChangerMotDePasseEcran() {
  const router = useRouter();
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [fermees, setFermees] = useState<number>();

  const different = confirmation.length > 0 && confirmation !== nouveau;
  const valide =
    !!actuel &&
    nouveau.length >= LONGUEUR_MOT_DE_PASSE_MIN &&
    confirmation === nouveau;

  const enregistrer = async () => {
    setEnCours(true);
    setErreur(undefined);
    try {
      setFermees(await changerLeMotDePasse(actuel, nouveau));
      // Les inscriptions des autres téléphones sont parties : on refait la
      // nôtre, au cas où elle datait d'avant que le serveur ne les distingue.
      void usePush.getState().synchroniser();
    } catch (cause) {
      setErreur(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  if (fermees !== undefined) {
    return (
      <EcranModale section="Mon compte" retour>
        <EnTete titre="Mot de passe" />
        <Carte>
          <Texte variante="sousTitre" accessibilityLiveRegion="polite">
            Mot de passe changé
          </Texte>
          <Texte variante="corps" style={styles.mention}>
            {fermees === 0
              ? 'Vous restez connecté·e ici.'
              : 'Vous restez connecté·e ici. Vos autres appareils sont déconnectés.'}
          </Texte>
        </Carte>
        <Bouton libelle="Terminé" onPress={() => router.back()} />
      </EcranModale>
    );
  }

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Mot de passe" />

      <Carte>
        <View style={styles.champs}>
          <Champ
            etiquette="Mot de passe actuel"
            value={actuel}
            onChangeText={setActuel}
            secureTextEntry
            autoCapitalize="none"
            textContentType="password"
          />
          <Champ
            etiquette="Nouveau mot de passe"
            value={nouveau}
            onChangeText={setNouveau}
            secureTextEntry
            autoCapitalize="none"
            textContentType="newPassword"
            placeholder={`${LONGUEUR_MOT_DE_PASSE_MIN} caractères au minimum`}
          />
          <Champ
            etiquette="Encore une fois"
            value={confirmation}
            onChangeText={setConfirmation}
            secureTextEntry
            autoCapitalize="none"
            textContentType="newPassword"
            {...(different ? { erreur: 'Les deux saisies diffèrent.' } : {})}
          />

          {erreur ? (
            <Texte
              variante="petit"
              accessibilityLiveRegion="polite"
              style={styles.erreur}
            >
              {erreur}
            </Texte>
          ) : null}

          <Bouton
            libelle="Changer mon mot de passe"
            enCours={enCours}
            disabled={!valide}
            onPress={() => void enregistrer()}
          />
          <Bouton
            libelle="Mot de passe oublié"
            ton="discret"
            onPress={() => router.push('/mot-de-passe')}
          />
        </View>
        <Texte variante="meta" style={styles.mention}>
          Vos autres appareils seront déconnectés.
        </Texte>
      </Carte>
    </EcranModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  champs: { gap: espacements.md },
  mention: { marginTop: espacements.sm },
  erreur: { color: colors.urgence },
}));
