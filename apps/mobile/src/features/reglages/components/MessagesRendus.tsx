import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import { Bouton, Carte, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';
import { rendreSesMessages } from '@/features/presence/services/secoursMessages';
import {
  useChat,
  useNombreDeVerification,
} from '@/features/presence/stores/chatStore';
import { messageLisible } from '@/lib/api/erreurs';
import { useAutre } from '../stores/sessionStore';

/**
 * L'un a tout perdu, l'autre peut lui rouvrir le passé.
 *
 * Le nombre se compare de vive voix avant : c'est ce qui distingue la personne
 * de quelqu'un qui aurait seulement son mot de passe.
 */
export function MessagesRendus({ coupleId }: { coupleId: string }) {
  const colors = useCouleurs();
  const cles = useChat((e) => e.cles);
  const nombre = useNombreDeVerification();
  const { prenom } = useAutre();

  /** La clé dont on compare le nombre : si elle change, tout est à refaire. */
  const [comparee, setComparee] = useState<string>();
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();

  // L'autre a pu agir depuis la dernière lecture.
  useFocusEffect(
    useCallback(() => {
      void useChat.getState().preparerLesCles(coupleId);
    }, [coupleId]),
  );

  if (!cles?.autre || !nombre) return null;
  const { autre } = cles;

  const rendre = async () => {
    setEnCours(true);
    setErreur(undefined);
    try {
      await rendreSesMessages(coupleId, autre);
      setComparee(undefined);
    } catch (cause) {
      setErreur(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  const leNombre = (
    <Texte
      variante="sousTitre"
      style={styles.nombre}
      accessibilityLabel={`Nombre de vérification : ${nombre.split('').join(' ')}`}
    >
      {nombre}
    </Texte>
  );

  return (
    <>
      {cles.mienneChangee && !cles.rendues ? (
        <Carte>
          <View style={styles.contenu}>
            <Texte variante="surtitre">Vos messages d’avant</Texte>
            <Texte variante="corps">
              {prenom} peut vous les rendre, depuis ce même écran sur son téléphone.
              Comparez d’abord ce nombre de vive voix.
            </Texte>
            {leNombre}
          </View>
        </Carte>
      ) : null}

      {cles.autresAnciennes?.length ? (
        <Carte>
          <View style={styles.contenu}>
            <Texte variante="surtitre">Les messages de {prenom}</Texte>
            {cles.autreRendues ? (
              <Texte variante="corps" accessibilityLiveRegion="polite">
                Ils lui sont rendus.
              </Texte>
            ) : comparee === autre ? (
              <>
                <Texte variante="corps">
                  Appelez {prenom} et comparez ce nombre avec le sien. S’il est
                  différent, ne rendez rien.
                </Texte>
                {leNombre}
                <Bouton
                  libelle="C’est le même, les rendre"
                  enCours={enCours}
                  onPress={() => void rendre()}
                />
                <Bouton
                  libelle="Annuler"
                  ton="discret"
                  disabled={enCours}
                  onPress={() => setComparee(undefined)}
                />
              </>
            ) : (
              <>
                <Texte variante="corps">
                  {prenom} est reparti·e sans vos anciens échanges. Vous pouvez les
                  lui rouvrir.
                </Texte>
                <Bouton
                  libelle="Rendre ses messages"
                  ton="secondaire"
                  onPress={() => setComparee(autre)}
                />
              </>
            )}
            {erreur ? (
              <Texte
                variante="petit"
                accessibilityLiveRegion="polite"
                style={{ color: colors.urgence }}
              >
                {erreur}
              </Texte>
            ) : null}
          </View>
        </Carte>
      ) : null}
    </>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  contenu: { gap: espacements.md },
  nombre: { textAlign: 'center' },
}));
