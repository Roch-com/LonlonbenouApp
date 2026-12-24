import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import { Bouton, Carte, EnTete, LigneContenu, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';
import { messageLisible } from '@/lib/api/erreurs';
import { ilYA } from '@/lib/temps';
import {
  fermerLesAutresSessions,
  fermerUneSession,
  lireMesSessions,
  type SessionOuverte,
} from '../api/gestionCompte.api';
import { nomAppareil } from '../services/nomAppareil';
import { usePush } from '../stores/pushStore';

/**
 * Pôle ⑥ — où mon compte est ouvert.
 *
 * Mon compte, et lui seul : l'application ne dit rien des appareils de l'autre,
 * ni ici ni ailleurs.
 */
export function AppareilsEcran() {
  const colors = useCouleurs();
  const [sessions, setSessions] = useState<SessionOuverte[]>();
  const [erreur, setErreur] = useState<string>();
  const [enCours, setEnCours] = useState(false);

  const charger = useCallback(async () => {
    try {
      setSessions(await lireMesSessions());
      setErreur(undefined);
    } catch (cause) {
      setErreur(messageLisible(cause));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void charger();
    }, [charger]),
  );

  const fermer = async (action: () => Promise<void>) => {
    setEnCours(true);
    try {
      await action();
      await charger();
    } catch (cause) {
      setErreur(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  const toutFermer = () =>
    Alert.alert('Déconnecter tous les autres appareils ?', undefined, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Déconnecter',
        style: 'destructive',
        onPress: () =>
          void fermer(async () => {
            await fermerLesAutresSessions();
            // Une inscription d'avant que le serveur ne les distingue est
            // partie avec les autres : on refait la nôtre.
            await usePush.getState().synchroniser();
          }),
      },
    ]);

  const celuiCi = sessions?.find((s) => s.courante);
  const autres = sessions?.filter((s) => !s.courante) ?? [];

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Appareils connectés" />

      {erreur ? (
        <Carte discrete>
          <Texte variante="petit" accessibilityLiveRegion="polite">
            {erreur}
          </Texte>
          {sessions ? null : (
            <Bouton
              libelle="Réessayer"
              ton="discret"
              onPress={() => void charger()}
            />
          )}
        </Carte>
      ) : null}

      {!sessions && !erreur ? <ActivityIndicator color={colors.accent} /> : null}

      {celuiCi ? (
        <Carte>
          <Texte variante="surtitre">Cet appareil</Texte>
          <View style={styles.liste}>
            <LigneContenu
              icone="smartphone"
              titre={nomAppareil() ?? celuiCi.appareil ?? 'Ce téléphone'}
              detail="Actif maintenant"
            />
          </View>
        </Carte>
      ) : null}

      {sessions ? (
        <Carte>
          <Texte variante="surtitre">Vos autres appareils</Texte>
          <View style={styles.liste}>
            {autres.length === 0 ? (
              <Texte variante="corpsDoux">Aucun.</Texte>
            ) : (
              autres.map((s) => (
                <LigneContenu
                  key={s.id}
                  icone="smartphone"
                  titre={s.appareil ?? 'Appareil sans nom'}
                  detail={`Actif ${ilYA(s.activeLe)}`}
                  verbe="Déconnecter"
                  {...(enCours
                    ? {}
                    : {
                        onRetirer: () => void fermer(() => fermerUneSession(s.id)),
                      })}
                />
              ))
            )}
          </View>
        </Carte>
      ) : null}

      {autres.length > 0 ? (
        <>
          <Bouton
            libelle="Déconnecter tous les autres"
            ton="secondaire"
            enCours={enCours}
            onPress={toutFermer}
          />
          <Texte variante="meta">
            Un appareil inconnu ? Déconnectez-le, puis changez votre mot de passe.
          </Texte>
        </>
      ) : null}
    </EcranModale>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  liste: { marginTop: espacements.md, gap: espacements.md },
}));
