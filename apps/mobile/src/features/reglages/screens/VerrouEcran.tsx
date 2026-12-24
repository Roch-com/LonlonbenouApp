import { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { DefinitionPin } from '../components/DefinitionPin';
import { LigneInterrupteur } from '../components/LigneInterrupteur';
import { DELAI_GRACE_MS, useVerrou } from '../stores/verrouStore';

/** Pôle ⑥ — le verrou de l'application. */
export function VerrouEcran() {
  const actif = useVerrou((e) => e.actif);
  const biometrie = useVerrou((e) => e.biometrie);
  const activerVerrou = useVerrou((e) => e.activerVerrou);
  const desactiverVerrou = useVerrou((e) => e.desactiverVerrou);
  const basculerBiometrie = useVerrou((e) => e.basculerBiometrie);
  const verrouiller = useVerrou((e) => e.verrouiller);

  const [saisie, setSaisie] = useState(false);
  const [capteur, setCapteur] = useState<boolean>();

  useEffect(() => {
    void (async () => {
      const materiel = await LocalAuthentication.hasHardwareAsync();
      const enrole = await LocalAuthentication.isEnrolledAsync();
      setCapteur(materiel && enrole);
    })();
  }, []);

  const enregistrerPin = async (pin: string) => {
    const resultat = await activerVerrou(pin);
    if (!resultat.ok)
      return resultat.message ?? 'Ce code n’a pas pu être enregistré.';
    setSaisie(false);
    return undefined;
  };

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Verrou de l’application" />

      {saisie ? (
        <Carte>
          <DefinitionPin
            titre={actif ? 'Nouveau code' : undefined}
            onValide={enregistrerPin}
            onAnnuler={() => setSaisie(false)}
          />
        </Carte>
      ) : (
        <>
          <Carte>
            <View style={styles.liste}>
              <LigneInterrupteur
                libelle="Demander à l’ouverture"
                detail={
                  actif
                    ? 'Biométrie, avec votre code en secours.'
                    : 'L’app s’ouvre sans rien demander.'
                }
                actif={actif}
                onChanger={(valeur) => {
                  if (valeur) setSaisie(true);
                  else void desactiverVerrou();
                }}
              />
              {actif ? (
                <LigneInterrupteur
                  libelle="Biométrie"
                  detail={
                    capteur === false
                      ? 'Aucun capteur configuré sur cet appareil.'
                      : 'Empreinte ou visage, selon votre appareil.'
                  }
                  actif={biometrie && capteur !== false}
                  desactive={capteur === false}
                  onChanger={(v) => void basculerBiometrie(v)}
                />
              ) : null}
            </View>
          </Carte>

          {actif ? (
            <>
              <Bouton
                libelle="Changer mon code"
                ton="secondaire"
                onPress={() => setSaisie(true)}
              />
              <Bouton
                libelle="Verrouiller maintenant"
                ton="discret"
                onPress={verrouiller}
              />
              <Texte variante="meta">
                Se reverrouille après {DELAI_GRACE_MS / 1000} secondes en
                arrière-plan.
              </Texte>
            </>
          ) : null}
        </>
      )}
    </EcranModale>
  );
}

const styles = stylesDynamiques(() => ({
  liste: { gap: espacements.lg },
}));
