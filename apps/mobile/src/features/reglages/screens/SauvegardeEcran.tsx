import { useState } from 'react';
import { Alert, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  codeSecoursComplet,
  formaterCodeSecours,
  normaliserCode,
  type Theme,
} from '@lonlonbenu/shared';
import { Bouton, Carte, Champ, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';
import {
  nouveauCodeSecours,
  oublierMaSauvegarde,
  repartirAvecUneCleNeuve,
  retrouverMaCle,
  sauvegarderMaCle,
} from '@/features/presence/services/secoursMessages';
import { useChat } from '@/features/presence/stores/chatStore';
import { messageLisible } from '@/lib/api/erreurs';
import { MessagesRendus } from '../components/MessagesRendus';
import { useSessionServeur } from '../stores/sessionServeurStore';

const LONGUEUR_AFFICHEE = 24;

/** Pôle ⑥ — garder ses messages en changeant de téléphone. */
export function SauvegardeEcran() {
  const colors = useCouleurs();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const moiId = useSessionServeur((e) => e.partenaireId);
  const cles = useChat((e) => e.cles);

  /** Le code en cours de création. Il n'existe que tant que l'écran vit. */
  const [nouveau, setNouveau] = useState<string>();
  const [saisie, setSaisie] = useState('');
  const [copie, setCopie] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string>();

  if (!coupleId || !moiId) {
    return (
      <EcranModale section="Mon compte" retour>
        <EnTete titre="Sauvegarde des messages" />
        <Texte variante="corps">Reliez d’abord vos deux comptes.</Texte>
      </EcranModale>
    );
  }

  const executer = async (action: () => Promise<string | undefined>) => {
    setEnCours(true);
    setMessage(undefined);
    try {
      setMessage(await action());
    } catch (cause) {
      setMessage(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  const creer = () => {
    setNouveau(nouveauCodeSecours());
    setSaisie('');
    setCopie(false);
    setMessage(undefined);
  };

  const confirmer = () =>
    executer(async () => {
      if (!nouveau) return undefined;
      if (normaliserCode(saisie) !== nouveau.slice(-4)) {
        return 'Ce ne sont pas les quatre derniers caractères de ce code.';
      }
      await sauvegarderMaCle(coupleId, moiId, nouveau);
      setNouveau(undefined);
      setSaisie('');
      return undefined;
    });

  const retrouver = () =>
    executer(async () => {
      if (!(await retrouverMaCle(coupleId, moiId, saisie))) {
        return 'Ce code n’ouvre pas votre sauvegarde. Vérifiez chaque caractère.';
      }
      setSaisie('');
      return undefined;
    });

  const verifier = () =>
    executer(async () => {
      await useChat.getState().preparerLesCles(coupleId);
      const apres = useChat.getState().cles;
      return apres?.ailleurs && !apres.secoursLe
        ? 'Pas encore de sauvegarde sur votre compte.'
        : undefined;
    });

  const repartir = () =>
    Alert.alert(
      'Repartir sans vos anciens messages ?',
      'Vos messages, photos et confidences d’avant ne s’ouvriront plus sur votre compte, sauf si l’autre vous les rend.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Repartir de zéro',
          style: 'destructive',
          onPress: () =>
            void executer(async () => {
              await repartirAvecUneCleNeuve(coupleId);
              setSaisie('');
              return undefined;
            }),
        },
      ],
    );

  const oublier = () =>
    Alert.alert(
      'Supprimer la sauvegarde ?',
      'Votre code ne servira plus. Sans ce téléphone, vos messages seraient perdus.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () =>
            void executer(async () => {
              await oublierMaSauvegarde(coupleId);
              return undefined;
            }),
        },
      ],
    );

  const contenu = () => {
    if (!cles?.mienne) {
      return (
        <Bouton
          libelle="Vérifier"
          enCours={enCours}
          onPress={() => void verifier()}
        />
      );
    }

    if (cles.ailleurs && cles.secoursLe) {
      return (
        <>
          <Champ
            etiquette="Votre code de secours"
            value={saisie}
            onChangeText={(texte) => setSaisie(formaterCodeSecours(texte))}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            maxLength={LONGUEUR_AFFICHEE}
            placeholder="ABCD EFGH …"
          />
          <Bouton
            libelle="Retrouver mes messages"
            enCours={enCours}
            disabled={!codeSecoursComplet(saisie)}
            onPress={() => void retrouver()}
          />
          <Bouton
            libelle="Je n’ai plus mon code"
            ton="discret"
            disabled={enCours}
            onPress={() =>
              Alert.alert(
                'Vous avez encore l’ancien téléphone ?',
                'Créez-y un nouveau code dans « Sauvegarde des messages », puis saisissez-le ici.',
                [
                  { text: 'Je l’ai', style: 'cancel' },
                  { text: 'Je ne l’ai plus', onPress: repartir },
                ],
              )
            }
          />
        </>
      );
    }

    if (cles.ailleurs) {
      return (
        <>
          <Texte variante="corps">
            Vos messages sont sur votre autre téléphone. Ouvrez-y « Sauvegarde des
            messages » et créez un code.
          </Texte>
          <Bouton
            libelle="C’est fait"
            enCours={enCours}
            onPress={() => void verifier()}
          />
          <Bouton
            libelle="Je n’ai plus ce téléphone"
            ton="discret"
            disabled={enCours}
            onPress={repartir}
          />
        </>
      );
    }

    if (nouveau) {
      return (
        <>
          <Texte
            variante="titre"
            selectable
            accessibilityLabel={nouveau.split('').join(' ')}
            style={styles.code}
          >
            {formaterCodeSecours(nouveau)}
          </Texte>
          <Texte variante="corps">
            Notez-le hors de ce téléphone. Personne ne pourra vous le redonner, pas
            même nous.
          </Texte>
          <Bouton
            libelle={copie ? 'Copié' : 'Copier'}
            ton="secondaire"
            icone={copie ? 'check' : 'copy'}
            onPress={() => {
              void Clipboard.setStringAsync(formaterCodeSecours(nouveau));
              setCopie(true);
            }}
          />
          <Champ
            etiquette="Ses quatre derniers caractères"
            value={saisie}
            onChangeText={(texte) => setSaisie(normaliserCode(texte).slice(0, 4))}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
          />
          <Bouton
            libelle="Je l’ai noté"
            enCours={enCours}
            disabled={saisie.length < 4}
            onPress={() => void confirmer()}
          />
          <Bouton
            libelle="Annuler"
            ton="discret"
            disabled={enCours}
            onPress={() => {
              setNouveau(undefined);
              setSaisie('');
              setMessage(undefined);
            }}
          />
        </>
      );
    }

    if (cles.secoursLe) {
      return (
        <>
          <Texte variante="corps">
            Active depuis le{' '}
            {new Date(cles.secoursLe).toLocaleDateString('fr-FR', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
            .
          </Texte>
          <Bouton
            libelle="Créer un nouveau code"
            ton="secondaire"
            disabled={enCours}
            onPress={creer}
          />
          <Bouton
            libelle="Supprimer la sauvegarde"
            ton="discret"
            enCours={enCours}
            onPress={oublier}
          />
        </>
      );
    }

    return (
      <>
        <Texte variante="corps">
          Un code, connu de vous seul·e, rouvrira vos messages et vos photos sur un
          nouveau téléphone.
        </Texte>
        <Bouton libelle="Créer mon code" onPress={creer} />
      </>
    );
  };

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Sauvegarde des messages" />
      <Carte>
        <View style={styles.contenu}>
          {contenu()}
          {message ? (
            <Texte
              variante="petit"
              accessibilityLiveRegion="polite"
              style={{ color: colors.urgence }}
            >
              {message}
            </Texte>
          ) : null}
        </View>
      </Carte>
      <MessagesRendus coupleId={coupleId} />
    </EcranModale>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  contenu: { gap: espacements.md },
  code: { textAlign: 'center', letterSpacing: 1 },
}));
