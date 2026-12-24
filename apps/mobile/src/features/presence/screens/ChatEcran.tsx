import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Bouton, Carte, EnTeteApp, Texte } from '@/components/ui';
import {
  chrome,
  espacements,
  margeEcran,
  ombres,
  polices,
  rayons,
  typography,
} from '@/design/theme';
import {
  useSessionServeur,
  useServeurFaitAutorite,
} from '@/features/reglages/stores/sessionServeurStore';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { ActionsMessage, type ActionMessage } from '../components/ActionsMessage';
import { AlertesConversation } from '../components/AlertesConversation';
import { FilMessages, type FilMessagesRef } from '../components/FilMessages';
import { LignePresence } from '../components/LignePresence';
import { BandeauEpingle } from '../components/BandeauEpingle';
import { SelecteurEmoji } from '../components/SelecteurEmoji';
import { BoutonVocal } from '../components/BoutonVocal';
import { BoutonHumeur } from '../components/FeuilleHumeur';
import {
  useAnnexesLisibles,
  useFilLisible,
  type MessageLisible,
} from '../hooks/useLecturesDechiffrees';
import { apercuDuMessage } from '../services/apercuMessage';
import { useChat, useMessagesNonLus } from '../stores/chatStore';
import { useActivite } from '../stores/activiteStore';
import { useAppels } from '../stores/appelStore';
import { usePresence } from '../stores/presenceStore';
import { brouillonActuel, useBrouillon } from '@/lib/brouillons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';

/**
 * Rythme du sondage de repli.
 *
 * Les messages arrivent par le canal temps réel ; ce sondage ne sert qu'à
 * rattraper un canal mort. Il était à trente secondes, avec pour justification
 * qu'il « ne coûtait rien » — vrai pour la charge du serveur, faux pour la
 * base. Neon suspend son calcul après cinq minutes sans requête : sonder plus
 * souvent la maintient éveillée en continu, et l'écran laissé ouvert sur une
 * table consommait autant qu'une conversation.
 *
 * Dix minutes, donc : plus du double de la mise en veille, ce qui laisse la
 * base dormir la moitié du temps. Un canal rompu se rattrape dans ce délai,
 * et c'est tout ce qu'on demande à un filet.
 */
const INTERVALLE_FILET_MS = 10 * 60_000;

/**
 * Les emojis de réaction rapide.
 *
 * Six, comme dans les messageries qu'on connaît : assez pour couvrir ce qu'on
 * veut dire d'un geste, assez peu pour tenir sur une rangée sans défilement.
 * Ils sont volontairement tendres — c'est une conversation de couple, pas un
 * fil de commentaires.
 */
const EMOJIS_REACTION = ['❤️', '😍', '😂', '😮', '🥺', '👍'] as const;

/**
 * Pôle ① — Chat du couple, chiffré de bout en bout.
 *
 * Le serveur achemine des enveloppes qu'il ne peut pas ouvrir. Le clair
 * n'apparaît qu'ici, après déchiffrement local.
 */
export function ChatEcran() {
  const colors = useCouleurs();
  const marges = useSafeAreaInsets();
  const router = useRouter();
  const autre = useAutre();

  const etat = useSessionServeur((e) => e.etat);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const connecte = useServeurFaitAutorite();

  const cles = useChat((e) => e.cles);
  const preparerLesCles = useChat((e) => e.preparerLesCles);
  const charger = useChat((e) => e.charger);
  const envoyer = useChat((e) => e.envoyer);
  const marquerLus = useChat((e) => e.marquerLus);
  const nonLus = useMessagesNonLus(partenaireId ?? '');
  const chargerPresence = usePresence((e) => e.charger);
  const activiteAutre = useActivite((e) => e.autre);
  const battre = useActivite((e) => e.battre);

  const fil = useFilLisible();
  const annexes = useAnnexesLisibles();
  const { chargerPlus, completer, chercherAnnexes, renvoyer, supprimerLocal } =
    useChat.getState();

  const cleBrouillon = `chat:${partenaireId ?? ''}`;
  const [brouillon, setBrouillon] = useBrouillon(cleBrouillon);
  const liste = useRef<FilMessagesRef>(null);

  /**
   * « J'écris », en référence plutôt qu'en état.
   *
   * Chaque frappe changerait l'état et redessinerait toute la conversation —
   * une liste entière rerendue à chaque lettre. La référence est lue par le
   * battement, qui part de toute façon toutes les vingt secondes.
   */
  const ecritRef = useRef(false);

  /** Message sur lequel la feuille d'actions est ouverte. */
  const [visee, setVisee] = useState<MessageLisible | undefined>();
  /** Message auquel le brouillon répond, s'il y en a un. */
  const [reponseA, setReponseA] = useState<MessageLisible | undefined>();

  const epingle = useChat((e) => e.epingle);
  const epingler = useChat((e) => e.epingler);
  const retirer = useChat((e) => e.retirer);
  const reagir = useChat((e) => e.reagir);

  /**
   * Le message épinglé, dans le fil ou à part s'il est plus ancien.
   *
   * Absent si l'épingle désigne un message qu'on ne trouve plus — le bandeau
   * disparaît alors plutôt que d'afficher un vide.
   */
  const messageEpingle = useMemo(
    () =>
      epingle
        ? (fil.find((m) => m.id === epingle.messageId) ??
          annexes.get(epingle.messageId))
        : undefined,
    [epingle, fil, annexes],
  );

  // L'épingle et les citations plus anciennes que ce qui est chargé. Les
  // messages scellés font foi : le fil ouvert, lui, se remplit peu à peu.
  const messagesScelles = useChat((e) => e.messages);
  const resteDesAnciens = useChat((e) => !!e.curseur);
  useEffect(() => {
    if (!connecte || !coupleId || !resteDesAnciens) return;
    const charges = new Set(messagesScelles.map((m) => m.id));
    const cites = [epingle?.messageId, ...fil.map((m) => m.repondA)];
    const manquants = cites.filter((id) => !!id && !charges.has(id)) as string[];
    if (manquants.length > 0) void chercherAnnexes(coupleId, manquants);
  }, [
    connecte,
    coupleId,
    resteDesAnciens,
    messagesScelles,
    epingle,
    fil,
    // Au-delà d'une cinquantaine, le reste se demande au tour suivant.
    annexes,
    chercherAnnexes,
  ]);

  const remonter = useCallback(() => {
    if (connecte && coupleId) void chargerPlus(coupleId);
  }, [connecte, coupleId, chargerPlus]);

  const chercher = useCallback(
    async (id: string) => {
      const present = (messages: readonly { id: string }[]) =>
        messages.some((m) => m.id === id);
      if (connecte && coupleId) await completer(coupleId, present);
      return present(useChat.getState().messages);
    },
    [connecte, coupleId, completer],
  );

  const envoyerVocal = useChat((e) => e.envoyerVocal);
  const lancerAppel = useAppels((e) => e.appeler);
  /**
   * Message de circonstance : micro refusé, note trop courte, appel qui ne
   * peut pas partir. Refermable d'un appui.
   */
  const [erreurVocale, setErreurVocale] = useState<string>();
  const erreurAppel = useAppels((e) => e.erreur);

  /** Stable d'un rendu à l'autre : les bulles sont mémoïsées. */
  const viser = useCallback((message: MessageLisible) => {
    // Un retour tactile confirme que l'appui long a été compris, avant même
    // que la feuille n'apparaisse.
    void Haptics.selectionAsync();
    setVisee(message);
  }, []);

  const [clavierOuvert, setClavierOuvert] = useState(false);
  const [emojisOuverts, setEmojisOuverts] = useState(false);

  // La barre d'onglets, elle, s'efface par `tabBarHideOnKeyboard`.
  useEffect(() => {
    const montre = Keyboard.addListener('keyboardDidShow', () => {
      setClavierOuvert(true);
      setEmojisOuverts(false);
    });
    const cache = Keyboard.addListener('keyboardDidHide', () =>
      setClavierOuvert(false),
    );
    return () => {
      montre.remove();
      cache.remove();
    };
  }, []);

  // Les messages, eux, se chargent à la prise de focus, plus bas. Les lire ici
  // aussi faisait partir tout l'historique deux fois à l'ouverture.
  useEffect(() => {
    if (!connecte || !coupleId || !partenaireId) return;
    void preparerLesCles(coupleId);
    void chargerPresence(coupleId, partenaireId);
  }, [connecte, coupleId, partenaireId, preparerLesCles, chargerPresence]);

  /**
   * Filet de sécurité, pas mécanisme principal.
   *
   * Les messages arrivent maintenant par le canal ouvert, poussés par le
   * serveur : c'est instantané et ça ne coûte rien tant que rien ne se passe.
   * Ce sondage ne sert plus qu'aux cas où le canal a lâché sans qu'on le
   * sache — réseau qui bascule, socket fermé par un intermédiaire, serveur
   * redémarré.
   *
   * Il s'arrête dès que l'écran perd le premier plan et dès que l'application
   * passe en arrière-plan.
   */
  useFocusEffect(
    useCallback(() => {
      if (!connecte || !coupleId || !partenaireId) return;

      let vivant = true;
      const relire = () => {
        if (vivant && AppState.currentState === 'active') {
          void charger(coupleId, partenaireId);
        }
      };

      relire();
      const minuterie = setInterval(relire, INTERVALLE_FILET_MS);
      // En arrière-plan le canal se tait : au retour, on rattrape tout de
      // suite plutôt qu'au prochain passage du filet.
      const reveil = AppState.addEventListener('change', relire);

      return () => {
        vivant = false;
        clearInterval(minuterie);
        reveil.remove();
      };
    }, [connecte, coupleId, partenaireId, charger]),
  );

  /**
   * Lu dès que c'est à l'écran, y compris ce qui arrive pendant qu'on y est.
   *
   * Dépend du nombre de non lus et pas seulement de l'ouverture : une relecture
   * partie juste avant pouvait revenir après et réafficher la pastille.
   */
  useFocusEffect(
    useCallback(() => {
      if (!connecte || !coupleId || nonLus === 0) return;
      const marquer = () => {
        if (AppState.currentState === 'active') void marquerLus(coupleId);
      };
      marquer();
      // Arrivé pendant que l'application était rangée : lu au retour.
      const reveil = AppState.addEventListener('change', marquer);
      return () => reveil.remove();
    }, [connecte, coupleId, nonLus, marquerLus]),
  );

  /**
   * Battement de présence, tant que la conversation est à l'écran.
   *
   * Vingt secondes pour un seuil « en ligne » d'une minute : deux battements
   * peuvent se perdre sans que l'autre nous croie parti. C'est ce qui évite
   * le clignotement sur une connexion hésitante.
   *
   * Le battement est émis **ici et pas dans le store** : seul l'écran sait
   * qu'il est visible, et se signaler présent depuis une app rangée dans une
   * poche serait un mensonge — exactement celui que le seuil doit éviter.
   */
  useFocusEffect(
    useCallback(() => {
      if (!connecte || !coupleId) return;

      let vivant = true;
      const signaler = () => {
        if (vivant && AppState.currentState === 'active') {
          void battre(coupleId, ecritRef.current);
        }
      };

      signaler();
      const minuterie = setInterval(signaler, 20_000);

      return () => {
        vivant = false;
        clearInterval(minuterie);
        // Quitter l'écran, c'est cesser d'écrire. Sans ce dernier signal,
        // « écrit… » resterait affiché chez l'autre jusqu'à l'échéance.
        if (ecritRef.current && coupleId) {
          ecritRef.current = false;
          void battre(coupleId, false);
        }
      };
    }, [connecte, coupleId, battre]),
  );

  if (etat === 'anonyme' || (etat === 'connecte' && !coupleId)) {
    return (
      <View style={[styles.fond, styles.centre, { paddingTop: marges.top }]}>
        <Carte>
          <Texte variante="titre">Votre conversation</Texte>
          <Texte variante="corpsDoux" style={styles.intro}>
            Reliez vos deux comptes pour commencer à vous écrire.
          </Texte>
          <View style={styles.action}>
            <Bouton
              libelle={etat === 'anonyme' ? 'Se connecter' : 'Relier nos comptes'}
              onPress={() =>
                router.push(etat === 'anonyme' ? '/connexion' : '/appairage')
              }
            />
          </View>
        </Carte>
      </View>
    );
  }

  /**
   * Actions de la feuille.
   *
   * Le retrait ne s'offre que sur ses propres messages : effacer la parole de
   * l'autre n'est pas une fonctionnalité, c'est une prise de pouvoir. Il est
   * posé en dernier et teinté, pour qu'on ne le touche pas par accident en
   * cherchant « Répondre ».
   *
   * Un message retiré ne garde qu'une action : le décrocher s'il était
   * épinglé. Il n'y a plus de texte à copier ni à citer.
   */
  const actionsSurMessage: ActionMessage[] = visee?.envoi
    ? [
        {
          icone: 'refresh-cw',
          libelle: 'Réessayer',
          onPress: () => void renvoyer(coupleId!, visee.id),
        },
        {
          icone: 'trash-2',
          libelle: 'Supprimer',
          destructive: true,
          onPress: () => supprimerLocal(visee.id),
        },
      ]
    : visee
      ? [
          ...(visee.illisible || visee.retire
            ? []
            : [
                {
                  icone: 'corner-up-left' as const,
                  libelle: 'Répondre',
                  onPress: () => setReponseA(visee),
                },
                // Une note vocale n'a pas de texte à copier.
                ...(visee.vocal
                  ? []
                  : [
                      {
                        icone: 'copy' as const,
                        libelle: 'Copier le texte',
                        onPress: () => void Clipboard.setStringAsync(visee.texte),
                      },
                    ]),
              ]),
          ...(visee.retire
            ? []
            : [
                epingle?.messageId === visee.id
                  ? {
                      icone: 'bookmark' as const,
                      libelle: 'Décrocher l’épingle',
                      onPress: () => void epingler(coupleId!),
                    }
                  : {
                      icone: 'bookmark' as const,
                      libelle: 'Épingler ce message',
                      onPress: () => void epingler(coupleId!, visee.id),
                    },
              ]),
          ...(visee.auteurId === partenaireId && !visee.retire
            ? [
                {
                  icone: 'trash-2' as const,
                  libelle: 'Retirer pour nous deux',
                  destructive: true,
                  onPress: () => void retirer(coupleId!, visee.id),
                },
              ]
            : []),
        ]
      : [];

  /**
   * Envoi d'un message.
   *
   * Le texte est lu à la source et le champ vidé aussitôt : deux appuis avant
   * le rendu suivant trouvent le second vide, et rien ne part en double.
   *
   * Un envoi qui échoue reste dans le fil. Le texte ne revient dans le champ
   * que s'il n'a même pas pu y entrer.
   */
  const envoyerLe = async () => {
    const texte = brouillonActuel(cleBrouillon).trim();
    if (!texte || !coupleId || !partenaireId) return;

    const citation = reponseA;
    setBrouillon('');
    setReponseA(undefined);

    // Le message est parti : on n'écrit plus. Sans ce signal, « écrit… »
    // s'afficherait encore chez l'autre au-dessus du message reçu.
    if (ecritRef.current) {
      ecritRef.current = false;
      void battre(coupleId, false);
    }

    const ok = await envoyer(coupleId, partenaireId, texte, 'texte', citation?.id);
    if (ok) return;
    setBrouillon((actuel) => (actuel ? `${texte}\n${actuel}` : texte));
    if (citation) setReponseA(citation);
  };

  return (
    <KeyboardAvoidingView
      style={styles.fond}
      // `padding` sur les deux plateformes : le contrôleur fournit la hauteur
      // réelle du clavier, là où le comportement natif d'Android ne la donne
      // plus depuis le passage au bord-à-bord.
      behavior="padding"
    >
      <EnTeteApp
        titre={autre.prenom}
        embleme={<Avatar partenaire={autre} taille={44} />}
        sousTitre={<LignePresence activite={activiteAutre} />}
        actions={
          coupleId
            ? [
                {
                  icone: 'phone' as const,
                  libelle: `Appeler ${autre.prenom}`,
                  onPress: () => {
                    setErreurVocale(undefined);
                    void lancerAppel(coupleId, 'audio');
                  },
                },
                {
                  icone: 'video' as const,
                  libelle: `Appeler ${autre.prenom} en vidéo`,
                  onPress: () => {
                    setErreurVocale(undefined);
                    void lancerAppel(coupleId, 'video');
                  },
                },
              ]
            : []
        }
      />

      <AlertesConversation prenomAutre={autre.prenom} />

      {/* Sous l'en-tête et au-dessus du fil : il doit rester visible quoi
          qu'on fasse défiler, c'est tout l'intérêt d'une épingle. */}
      {messageEpingle ? (
        <BandeauEpingle
          message={messageEpingle}
          deMoi={messageEpingle.auteurId === partenaireId}
          prenomAutre={autre.prenom}
          onOuvrir={() => liste.current?.allerAuMessage(messageEpingle.id)}
          onDecrocher={() => coupleId && void epingler(coupleId)}
        />
      ) : null}

      <FilMessages
        ref={liste}
        fil={fil}
        moiId={partenaireId}
        onAppuiLong={viser}
        onRepondre={setReponseA}
        annexes={annexes}
        onChargerAnciens={remonter}
        onChercher={chercher}
      />

      {reponseA ? (
        <View style={styles.reponse}>
          <View style={styles.reponseTexte}>
            <Texte variante="meta">
              Réponse à {reponseA.auteurId === partenaireId ? 'vous' : autre.prenom}
            </Texte>
            <Texte variante="petit" numberOfLines={1}>
              {apercuDuMessage(reponseA)}
            </Texte>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Annuler la réponse"
            hitSlop={10}
            onPress={() => setReponseA(undefined)}
          >
            <Feather name="x" size={18} color={colors.texteDoux} />
          </Pressable>
        </View>
      ) : null}

      {erreurVocale || erreurAppel ? (
        <Pressable
          onPress={() => {
            setErreurVocale(undefined);
            useAppels.setState({ erreur: undefined });
          }}
          accessibilityRole="button"
          accessibilityLabel="Masquer ce message"
          style={styles.erreurVocale}
        >
          <Texte variante="petit">{erreurVocale ?? erreurAppel}</Texte>
        </Pressable>
      ) : null}

      <View
        style={[
          styles.barre,
          {
            // Clavier fermé, il faut dégager la barre d'onglets ; clavier
            // ouvert, elle est masquée et lui réserver sa hauteur creuserait
            // un vide sous le champ de saisie. Le panneau d'emoji la dégage
            // lui-même.
            paddingBottom:
              clavierOuvert || emojisOuverts
                ? espacements.sm
                : marges.bottom + chrome.barreOnglets + espacements.sm,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            emojisOuverts ? 'Fermer les emoji' : 'Ouvrir les emoji'
          }
          onPress={() => {
            // Ouvrir le panneau referme le clavier système : les deux à la
            // fois ne laisseraient plus rien voir de la conversation.
            if (!emojisOuverts) Keyboard.dismiss();
            setEmojisOuverts((ouvert) => !ouvert);
          }}
          style={({ pressed }) => [styles.emoji, pressed && styles.envoiPresse]}
        >
          <Feather
            name={emojisOuverts ? 'x' : 'smile'}
            size={20}
            color={colors.texteDoux}
          />
        </Pressable>

        <TextInput
          style={styles.saisie}
          placeholder="Écrire à deux…"
          placeholderTextColor={colors.texteDoux}
          value={brouillon}
          onChangeText={(texte) => {
            setBrouillon(texte);
            // Première lettre : on le dit tout de suite plutôt que d'attendre
            // le prochain battement, sinon « écrit… » arriverait après le
            // message pour un mot vite tapé. Le champ vidé coupe le signal.
            const ecrit = texte.trim().length > 0;
            if (ecrit !== ecritRef.current) {
              ecritRef.current = ecrit;
              if (coupleId) void battre(coupleId, ecrit);
            }
          }}
          multiline
        />
        {/* Dès qu'on écrit, le champ reprend toute la place. */}
        {brouillon ? null : <BoutonHumeur />}

        {/* Le micro cède la place à la flèche dès qu'on écrit : c'est
            l'usage, et ça évite deux boutons d'envoi côte à côte. */}
        {brouillon.trim() ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Envoyer"
            onPress={() => void envoyerLe()}
            disabled={!cles?.echangePret}
            style={({ pressed }) => [
              styles.envoi,
              !cles?.echangePret && styles.envoiInactif,
              pressed && styles.envoiPresse,
            ]}
          >
            <Texte variante="sousTitre" style={styles.envoiTexte}>
              ↑
            </Texte>
          </Pressable>
        ) : (
          <BoutonVocal
            desactive={!cles?.echangePret}
            onErreur={(message) => setErreurVocale(message)}
            onEnvoyer={async (uri, dureeS) => {
              if (!coupleId || !partenaireId) return false;
              setErreurVocale(undefined);
              return envoyerVocal(coupleId, partenaireId, uri, dureeS);
            }}
          />
        )}
      </View>

      <ActionsMessage
        visible={!!visee}
        emojis={visee && !visee.retire && !visee.envoi ? EMOJIS_REACTION : []}
        {...(visee
          ? {
              emojiChoisi: visee.reactions.find(
                (r) => r.partenaireId === partenaireId,
              )?.emoji,
            }
          : {})}
        onReagir={(emoji) => {
          if (!visee || !coupleId) return;
          // Toucher l'emoji déjà posé le retire : c'est le comportement
          // attendu, et la seule façon de se raviser sans autre bouton.
          const mien = visee.reactions.find(
            (r) => r.partenaireId === partenaireId,
          )?.emoji;
          void reagir(coupleId, visee.id, mien === emoji ? undefined : emoji);
        }}
        onFermer={() => setVisee(undefined)}
        actions={actionsSurMessage}
      />

      {emojisOuverts ? (
        <View style={{ paddingBottom: marges.bottom + chrome.barreOnglets }}>
          <SelecteurEmoji
            onChoisir={(emoji) => setBrouillon((texte) => texte + emoji)}
          />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  // Au-dessus de la barre de saisie, et refermable d'un appui : c'est un
  // message de circonstance, pas un état durable de la conversation.
  erreurVocale: {
    marginHorizontal: margeEcran,
    marginBottom: espacements.xs,
    padding: espacements.sm,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
  },
  fond: { flex: 1, backgroundColor: colors.fond },
  centre: { justifyContent: 'center', paddingHorizontal: margeEcran },
  intro: { marginTop: espacements.xs },
  action: { marginTop: espacements.lg },
  /** Rappel du message auquel on répond, juste au-dessus du champ. */
  reponse: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
    marginHorizontal: margeEcran,
    marginBottom: espacements.xxs,
    paddingVertical: espacements.sm,
    paddingHorizontal: espacements.md,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
    borderLeftWidth: 2,
    borderLeftColor: colors.accent,
  },
  reponseTexte: { flex: 1, minWidth: 0, gap: 1 },
  barre: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: espacements.xs,
    paddingHorizontal: margeEcran,
    paddingTop: espacements.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.bordure,
    backgroundColor: colors.fondEleve,
    ...ombres.effleuree,
  },
  emoji: {
    width: 44,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saisie: {
    flex: 1,
    maxHeight: 120,
    minHeight: 48,
    paddingHorizontal: espacements.md,
    paddingVertical: espacements.sm,
    borderRadius: rayons.lg,
    backgroundColor: colors.fond,
    fontFamily: polices.corps,
    fontSize: typography.tailles.corps,
    color: colors.texte,
  },
  envoi: {
    width: 48,
    height: 48,
    borderRadius: rayons.rond,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  envoiInactif: { opacity: 0.4 },
  envoiPresse: { opacity: 0.85 },
  envoiTexte: { color: colors.texteInverse },
}));
