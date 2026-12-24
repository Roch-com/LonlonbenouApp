import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { formaterCode, type Theme } from '@lonlonbenu/shared';
import { Bouton, Carte, Champ, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { messageLisible } from '@/lib/api/erreurs';
import {
  confirmerLeChangementDAdresse,
  demanderLeChangementDAdresse,
} from '../api/gestionCompte.api';
import {
  chargerMonAdresse,
  definirMonAdresse,
  useMonAdresse,
} from '../stores/adresseStore';

/**
 * Pôle ⑥ — changer d'adresse, en deux temps.
 *
 * Le code part à la nouvelle adresse avant tout changement : une faute de
 * frappe enfermerait sinon la personne hors de son compte.
 */
export function AdresseEcran() {
  const router = useRouter();
  const adresse = useMonAdresse();

  const [courriel, setCourriel] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  /** La nouvelle adresse, une fois le code parti. */
  const [enAttente, setEnAttente] = useState<string>();
  const [code, setCode] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();

  useEffect(() => {
    void chargerMonAdresse();
  }, []);

  const executer = async (action: () => Promise<void>) => {
    setEnCours(true);
    setErreur(undefined);
    try {
      await action();
    } catch (cause) {
      setErreur(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  const demander = () =>
    executer(async () => {
      setEnAttente(await demanderLeChangementDAdresse(courriel.trim(), motDePasse));
      setMotDePasse('');
    });

  const confirmer = () =>
    executer(async () => {
      definirMonAdresse(await confirmerLeChangementDAdresse(code));
      router.back();
    });

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Adresse e-mail" />

      {adresse ? (
        <Carte>
          <Texte variante="surtitre">Adresse actuelle</Texte>
          <Texte variante="corps" style={styles.mention}>
            {adresse}
          </Texte>
        </Carte>
      ) : null}

      <Carte>
        <View style={styles.champs}>
          {enAttente ? (
            <>
              <Texte variante="corps" accessibilityLiveRegion="polite">
                Un code vient de partir vers {enAttente}.
              </Texte>
              <Champ
                etiquette="Code reçu"
                value={code}
                onChangeText={(saisi) => setCode(formaterCode(saisi))}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="ABCD-2345"
                maxLength={9}
              />
            </>
          ) : (
            <>
              <Champ
                etiquette="Nouvelle adresse"
                value={courriel}
                onChangeText={setCourriel}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                placeholder="vous@exemple.com"
              />
              <Champ
                etiquette="Votre mot de passe"
                value={motDePasse}
                onChangeText={setMotDePasse}
                secureTextEntry
                autoCapitalize="none"
                textContentType="password"
              />
            </>
          )}

          {erreur ? (
            <Texte
              variante="petit"
              accessibilityLiveRegion="polite"
              style={styles.erreur}
            >
              {erreur}
            </Texte>
          ) : null}

          {enAttente ? (
            <>
              <Bouton
                libelle="Confirmer"
                enCours={enCours}
                disabled={code.length < 9}
                onPress={() => void confirmer()}
              />
              <Bouton
                libelle="Recommencer"
                ton="discret"
                onPress={() => {
                  setEnAttente(undefined);
                  setCode('');
                  setErreur(undefined);
                }}
              />
            </>
          ) : (
            <Bouton
              libelle="Recevoir un code"
              enCours={enCours}
              disabled={!courriel.includes('@') || !motDePasse}
              onPress={() => void demander()}
            />
          )}
        </View>
        {enAttente ? (
          <Texte variante="meta" style={styles.mention}>
            Valable trente minutes, une seule fois.
          </Texte>
        ) : null}
      </Carte>
    </EcranModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  champs: { gap: espacements.md },
  mention: { marginTop: espacements.sm },
  erreur: { color: colors.urgence },
}));
