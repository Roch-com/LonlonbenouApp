import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type ListRenderItem,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { Texte } from '@/components/ui';
import { chrome, espacements, margeEcran, ombres, rayons } from '@/design/theme';
import {
  cleDeLigne,
  construireCitations,
  construireLignes,
  type LigneDuFil,
} from '@/lib/conversation';
import { jourLocal } from '@/lib/temps';
import type { MessageLisible } from '../hooks/useLecturesDechiffrees';
import { apercuDuMessage } from '../services/apercuMessage';
import { useActivite } from '../stores/activiteStore';
import { BulleMessage } from './BulleMessage';
import { DebutDuFil } from './DebutDuFil';
import { PointsDeSaisie } from './PointsDeSaisie';

export interface FilMessagesRef {
  revenirEnBas: () => void;
  allerAuMessage: (id: string) => void;
}

interface Props {
  /** Du plus ancien au plus récent. */
  fil: MessageLisible[];
  moiId: string | undefined;
  onAppuiLong: (message: MessageLisible) => void;
  onRepondre: (message: MessageLisible) => void;
  /** Messages cités dont la page n'est pas chargée. */
  annexes: ReadonlyMap<string, MessageLisible>;
  onChargerAnciens: () => void;
  /** Remonte jusqu'à ce message. Rend faux s'il est introuvable. */
  onChercher: (id: string) => Promise<boolean>;
  ref?: Ref<FilMessagesRef>;
}

type Ligne = LigneDuFil<MessageLisible>;

/**
 * Pendant qu'on relit plus haut, un message qui arrive s'ajoute dessous sans
 * déplacer ce qu'on lit.
 *
 * Au bas du fil, l'ancrage est coupé : la liste y reste d'elle-même, alors
 * qu'il retiendrait l'ancien dernier message puis défilerait vers le nouveau —
 * et trente messages reçus d'un coup referaient l'escalade à l'ouverture.
 */
const ANCRAGE = { minIndexForVisible: 0 };

/** Tentatives sans progrès avant de renoncer à rejoindre un message. */
const ESSAIS_MAX = 10;

const cleDeLaLigne = (ligne: Ligne) => ligne.cle;

/**
 * Le fil, dans une liste **inversée**.
 *
 * Son origine est en bas : elle s'ouvre donc sur le dernier message sans aucun
 * défilement. À l'endroit, elle dessinait d'abord les plus anciens, puis
 * courait après la fin à chaque lot rendu — on voyait la conversation remonter
 * le temps en escalier.
 *
 * Ce que l'inversion retourne : `ListHeaderComponent` est **en bas** de
 * l'écran, `ListFooterComponent` **en haut**, et un décalage nul veut dire
 * « au dernier message ».
 *
 * Mémoïsé, et séparé du champ de saisie : chaque lettre tapée refaisait la
 * liste entière.
 */
export const FilMessages = memo(function FilMessages({
  fil,
  moiId,
  onAppuiLong,
  onRepondre,
  annexes,
  onChargerAnciens,
  onChercher,
  ref,
}: Props) {
  const colors = useCouleurs();
  const liste = useRef<FlatList<Ligne>>(null);

  // « Aujourd'hui » devient « Hier » à minuit, même sans nouveau message.
  const aujourdhui = jourLocal();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lignes = useMemo(() => construireLignes(fil), [fil, aujourdhui]);
  const citations = useMemo(
    () => construireCitations(fil, moiId, apercuDuMessage, annexes),
    [fil, moiId, annexes],
  );
  const aDesIllisibles = useMemo(() => fil.some((m) => m.illisible), [fil]);

  // ── Position ─────────────────────────────────────────────────────────
  const decalage = useRef(0);
  const hauteur = useRef(0);
  const presDuBasRef = useRef(true);
  const [presDuBas, setPresDuBas] = useState(true);
  /** Un message est arrivé dessous pendant qu'on lisait plus haut. */
  const [nouveau, setNouveau] = useState(false);

  const auDefilement = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      decalage.current = nativeEvent.contentOffset.y;
      hauteur.current = nativeEvent.layoutMeasurement.height;
      // Une demi-hauteur de tolérance : on « suit » la conversation sans
      // devoir être collé au dernier pixel.
      const proche = decalage.current < hauteur.current * 0.5;
      if (proche === presDuBasRef.current) return;
      presDuBasRef.current = proche;
      setPresDuBas(proche);
      if (proche) setNouveau(false);
    },
    [],
  );

  // ── Rejoindre un message ─────────────────────────────────────────────
  const cible = useRef<{ cle: string; essais: number; mesure: number } | undefined>(
    undefined,
  );
  const echec = useRef(false);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Rendu élargi pendant un saut lointain, pour y arriver en peu d'étapes. */
  const [sautLointain, setSautLointain] = useState(false);
  /** Bulle signalée après le saut. */
  const [repere, setRepere] = useState<string>();

  const lignesRef = useRef(lignes);
  useEffect(() => {
    lignesRef.current = lignes;
  }, [lignes]);

  /** Message attendu, dont la page est en route. */
  const attendu = useRef<string>(undefined);
  const [recherche, setRecherche] = useState(false);

  const abandonner = useCallback(() => {
    clearTimeout(minuterie.current);
    cible.current = undefined;
    attendu.current = undefined;
    setRecherche(false);
    setSautLointain(false);
  }, []);

  useEffect(() => () => clearTimeout(minuterie.current), []);

  const viserLaCible = useCallback(
    (anime: boolean) => {
      const visee = cible.current;
      if (!visee) return;
      const index = lignesRef.current.findIndex((l) => l.cle === visee.cle);
      if (index < 0) return abandonner();

      echec.current = false;
      // Au milieu de l'écran, pour voir aussi ce qui l'entoure.
      liste.current?.scrollToIndex({ index, animated: anime, viewPosition: 0.5 });
      // `onScrollToIndexFailed` est appelé dans la foulée, avant ce point.
      if (echec.current) return;

      abandonner();
      setRepere(visee.cle);
      minuterie.current = setTimeout(() => setRepere(undefined), 1600);
    },
    [abandonner],
  );

  /**
   * La hauteur des lignes jamais dessinées est inconnue : on s'approche
   * d'autant qu'on le peut, on laisse la liste mesurer, et on recommence.
   */
  const auSautManque = useCallback(
    (info: {
      index: number;
      highestMeasuredFrameIndex: number;
      averageItemLength: number;
    }) => {
      echec.current = true;
      const visee = cible.current;
      if (!visee) return;

      const progresse = info.highestMeasuredFrameIndex > visee.mesure;
      visee.mesure = info.highestMeasuredFrameIndex;
      visee.essais = progresse ? 0 : visee.essais + 1;
      if (visee.essais > ESSAIS_MAX) return abandonner();

      setSautLointain(true);
      liste.current?.scrollToOffset({
        offset: info.averageItemLength * info.index,
        animated: false,
      });
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => viserLaCible(false), 80);
    },
    [abandonner, viserLaCible],
  );

  const allerAuMessage = useCallback(
    (id: string) => {
      clearTimeout(minuterie.current);
      setRepere(undefined);
      const cle = cleDeLigne(id);
      if (lignesRef.current.some((l) => l.cle === cle)) {
        attendu.current = undefined;
        setRecherche(false);
        cible.current = { cle, essais: 0, mesure: -1 };
        viserLaCible(true);
        return;
      }
      cible.current = undefined;
      attendu.current = id;
      setRecherche(true);
      void onChercher(id).then((trouve) => {
        if (!trouve && attendu.current === id) abandonner();
      });
    },
    [viserLaCible, onChercher, abandonner],
  );

  // La page est arrivée, et le message vient d'être ouvert.
  useEffect(() => {
    const id = attendu.current;
    if (id && lignes.some((l) => l.cle === cleDeLigne(id))) allerAuMessage(id);
  }, [lignes, allerAuMessage]);

  const revenirEnBas = useCallback(() => {
    abandonner();
    // De loin, on saute : l'animation ferait défiler des semaines entières.
    const proche = decalage.current < hauteur.current * 3;
    liste.current?.scrollToOffset({ offset: 0, animated: proche });
  }, [abandonner]);

  useImperativeHandle(ref, () => ({ revenirEnBas, allerAuMessage }), [
    revenirEnBas,
    allerAuMessage,
  ]);

  // ── Arrivée d'un message ─────────────────────────────────────────────
  const derniereCle = useRef<string>(undefined);
  useEffect(() => {
    const tete = lignes[0];
    const precedente = derniereCle.current;
    derniereCle.current = tete?.cle;

    if (tete?.sorte !== 'message' || !precedente || precedente === tete.cle) return;
    // Un envoi échoué qui se retire n'est pas une arrivée.
    if (!lignes.some((l) => l.cle === precedente)) return;

    if (tete.message.auteurId === moiId || presDuBasRef.current) {
      // Le sien ramène toujours en bas ; celui de l'autre, si on y était
      // presque. Déjà en bas, rien à faire : la ligne y est.
      if (decalage.current <= 0) return;
      const image = requestAnimationFrame(revenirEnBas);
      return () => cancelAnimationFrame(image);
    }
    setNouveau(true);
  }, [lignes, moiId, revenirEnBas]);

  const dessiner = useCallback<ListRenderItem<Ligne>>(
    ({ item }) =>
      item.sorte === 'jour' ? (
        <View style={styles.jour}>
          <Texte variante="meta" style={styles.jourTexte}>
            {item.libelle}
          </Texte>
        </View>
      ) : (
        <BulleMessage
          message={item.message}
          deMoi={item.message.auteurId === moiId}
          suiteDuPrecedent={item.suiteDuPrecedent}
          dernierDuGroupe={item.dernierDuGroupe}
          cite={citations.get(item.message.id)}
          repere={item.cle === repere}
          onAppuiLong={onAppuiLong}
          onOuvrirCitation={allerAuMessage}
          {...(item.message.retire || item.message.illisible || item.message.envoi
            ? {}
            : { onGlisserPourRepondre: onRepondre })}
        />
      ),
    [moiId, citations, repere, onAppuiLong, onRepondre, allerAuMessage],
  );

  return (
    <View style={styles.cadre}>
      <FlatList
        ref={liste}
        style={styles.cadre}
        inverted
        data={lignes}
        keyExtractor={cleDeLaLigne}
        renderItem={dessiner}
        {...(presDuBas ? {} : { maintainVisibleContentPosition: ANCRAGE })}
        initialNumToRender={15}
        maxToRenderPerBatch={sautLointain ? 60 : 10}
        windowSize={sautLointain ? 41 : 11}
        updateCellsBatchingPeriod={50}
        // Actif par défaut sur Android : il retire les vues sorties du champ,
        // ce qui laisse des trous entre des bulles de hauteurs inégales et
        // fausse le point d'ancrage ci-dessus.
        removeClippedSubviews={false}
        contentContainerStyle={styles.contenu}
        ListHeaderComponent={SaisieEnCours}
        ListFooterComponent={
          <DebutDuFil
            aDesIllisibles={aDesIllisibles}
            onChargerAnciens={onChargerAnciens}
          />
        }
        onEndReached={onChargerAnciens}
        onEndReachedThreshold={1.5}
        onScroll={auDefilement}
        scrollEventThrottle={32}
        onScrollToIndexFailed={auSautManque}
        // La main reprend la priorité sur un saut encore en route.
        onScrollBeginDrag={abandonner}
      />

      {recherche ? (
        <View style={styles.recherche} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.accent} />
          <Texte variante="meta">On y remonte…</Texte>
        </View>
      ) : null}

      {!presDuBas ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            nouveau
              ? 'Nouveau message, revenir en bas'
              : 'Revenir aux derniers messages'
          }
          onPress={revenirEnBas}
          style={({ pressed }) => [styles.retourBas, pressed && styles.presse]}
        >
          <Feather name="chevron-down" size={20} color={colors.texte} />
          {nouveau ? <View style={styles.pastille} /> : null}
        </Pressable>
      ) : null}
    </View>
  );
});

/**
 * « Écrit… » au bas du fil : c'est là que le regard attend une réponse.
 *
 * Toujours monté, même vide : l'ancrage de la liste compte cet élément, et le
 * faire apparaître et disparaître le décalerait d'un rang.
 */
function SaisieEnCours() {
  const ecrit = useActivite((e) => !!e.autre?.ecrit);
  return ecrit ? (
    <View style={styles.saisieBulle}>
      <PointsDeSaisie taille={6} />
    </View>
  ) : null;
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  cadre: { flex: 1 },
  contenu: {
    paddingHorizontal: margeEcran,
    paddingVertical: espacements.md,
    gap: espacements.sm,
  },
  jour: {
    alignSelf: 'center',
    marginVertical: espacements.md,
    paddingVertical: espacements.xxs,
    paddingHorizontal: espacements.sm,
    borderRadius: rayons.rond,
    backgroundColor: colors.fondNuance,
  },
  recherche: {
    position: 'absolute',
    top: espacements.sm,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xs,
    paddingVertical: espacements.xs,
    paddingHorizontal: espacements.md,
    borderRadius: rayons.rond,
    backgroundColor: colors.fondEleve,
    ...ombres.flottant,
  },
  jourTexte: { textTransform: 'capitalize' },
  /** Bulle vide à gauche, aux dimensions d'un message court. */
  saisieBulle: {
    alignSelf: 'flex-start',
    marginTop: espacements.sm,
    paddingVertical: espacements.sm + 2,
    paddingHorizontal: espacements.md,
    borderRadius: rayons.lg,
    borderBottomLeftRadius: rayons.sm,
    backgroundColor: colors.fondEleve,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.bordure,
  },
  /** À droite, là où le pouce l'atteint sans changer la prise du téléphone. */
  retourBas: {
    position: 'absolute',
    right: margeEcran,
    bottom: espacements.sm,
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fondEleve,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.bordure,
    ...ombres.flottant,
  },
  pastille: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: rayons.rond,
    backgroundColor: colors.tendresse,
  },
  presse: { opacity: 0.85 },
}));
