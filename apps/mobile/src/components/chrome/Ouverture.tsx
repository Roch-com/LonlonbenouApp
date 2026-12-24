import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { Texte } from '@/components/ui';
import { MarqueAnimee } from './MarqueAnimee';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useContexteTheme } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';

/**
 * Le temps que la marque entière reste immobile à l'écran, une fois l'app prête.
 *
 * Il se compte depuis la **fin** du mouvement, l'or scellé compris. Il partait
 * auparavant de la rencontre des deux moitiés, six dixièmes de seconde avant
 * que l'or ait fini de venir : le fondu s'enclenchait presque au moment où la
 * marque devenait complète, et on n'avait pas le temps de la voir entière.
 */
const REPOS_MS = 900;
const FONDU_MS = 560;

/** Taille de la marque à l'ouverture. */
const MARQUE_PX = 108;

// L'écran natif montre déjà les deux moitiés, à cette taille et à cette place.
// Il reste jusqu'à ce que les nôtres soient peintes : on passe de l'un à
// l'autre sans que rien ne bouge ni ne s'éteigne.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ fade: false, duration: 0 });
// Filet : une erreur avant notre premier rendu ne doit pas laisser l'écran
// natif cacher le message qui l'explique.
setTimeout(() => SplashScreen.hide(), 6000);

/**
 * L'ouverture se joue une fois par lancement. Changer de thème dans les
 * réglages remonte tout l'arbre : elle repartait alors pour quatre secondes.
 */
let dejaJouee = false;

interface Props {
  /** Vrai quand l'app peut prendre le relais — polices chargées, session lue. */
  prete: boolean;
  children: ReactNode;
}

/**
 * Ouverture de l'application.
 *
 * Une app qui s'ouvre d'un coup sur son tableau de bord paraît brutale ; une
 * qui fait patienter trop longtemps paraît lente. Le compromis retenu : la
 * marque apparaît, respire une demi-seconde, puis s'efface en laissant le
 * contenu monter d'en dessous.
 *
 * Le mouvement dure moins d'une seconde en tout, et **ne bloque rien** — le
 * contenu est monté derrière dès le premier instant. Si l'app est prête avant
 * la fin, on ne rallonge pas ; si elle traîne, l'ouverture attend sans à-coup.
 *
 * L'échelle de la marque se resserre vers 1 plutôt que de partir en dessous :
 * un motif qui rétrécit légèrement donne l'impression de se poser, là où un
 * motif qui grandit semble sauter vers l'avant. C'est `MarqueAnimee` qui la
 * porte désormais.
 *
 * La marque, elle, se construit — `MarqueAnimee` fait venir ses deux moitiés
 * l'une vers l'autre. Le nom et la devise n'arrivent qu'ensuite : les faire
 * monter pendant le rapprochement aurait mis deux mouvements en concurrence, et
 * c'est la marque qu'on doit regarder.
 *
 * Le repos ne commence qu'une fois ce mouvement **entièrement** terminé, or
 * compris. Sans quoi une application prête tout de suite — le cas ordinaire au
 * deuxième lancement — couperait l'ouverture en plein milieu.
 */
export function Ouverture({ prete, children }: Props) {
  const { theme, enChargement } = useContexteTheme();
  const { degrades, mode } = theme;
  const [peinte, setPeinte] = useState(false);
  const [terminee, setTerminee] = useState(dejaJouee);
  const [marqueFaite, setMarqueFaite] = useState(false);

  const opacite = useRef(new Animated.Value(1)).current;
  const opaciteNom = useRef(new Animated.Value(0)).current;
  const monteeNom = useRef(new Animated.Value(10)).current;
  const monteeContenu = useRef(new Animated.Value(dejaJouee ? 0 : 16)).current;
  const opaciteContenu = useRef(new Animated.Value(dejaJouee ? 1 : 0)).current;

  // Le départ attend deux choses : que nos moitiés soient à l'écran, et que le
  // thème choisi soit relu. Sans la seconde, un thème différent de celui du
  // téléphone remontait l'arbre en cours de route, et l'ouverture repartait de
  // zéro.
  const depart = peinte && !enChargement;
  useEffect(() => {
    if (!depart) return;
    // La mise en page précède la peinture d'une image : partir plus tôt
    // laisserait voir le fond nu.
    const image = requestAnimationFrame(() => SplashScreen.hide());
    return () => cancelAnimationFrame(image);
  }, [depart]);

  // Le nom vient après la marque, et de dessous : il la présente plutôt que de
  // lui disputer l'attention.
  const surRencontre = useCallback(() => {
    Animated.parallel([
      Animated.timing(opaciteNom, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(monteeNom, {
        toValue: 0,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [opaciteNom, monteeNom]);

  const surMarqueFinie = useCallback(() => setMarqueFaite(true), []);

  useEffect(() => {
    if (!prete || !marqueFaite) return;

    const minuterie = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacite, {
          toValue: 0,
          duration: FONDU_MS,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opaciteContenu, {
          toValue: 1,
          duration: FONDU_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(monteeContenu, {
          toValue: 0,
          duration: FONDU_MS + 120,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        // Le voile est retiré de l'arbre une fois invisible : le laisser
        // capterait les touchers et masquerait l'app sans qu'on voie pourquoi.
        if (!finished) return;
        dejaJouee = true;
        setTerminee(true);
      });
    }, REPOS_MS);

    return () => clearTimeout(minuterie);
  }, [prete, marqueFaite, opacite, opaciteContenu, monteeContenu]);

  return (
    <View style={styles.cadre}>
      <Animated.View
        style={[
          styles.contenu,
          { opacity: opaciteContenu, transform: [{ translateY: monteeContenu }] },
        ]}
      >
        {children}
      </Animated.View>

      {terminee ? null : (
        <Animated.View
          style={[styles.voile, { opacity: opacite }]}
          onLayout={() => setPeinte(true)}
          pointerEvents={prete ? 'none' : 'auto'}
        >
          <LinearGradient
            colors={[...degrades.fond]}
            locations={[0, 0.5, 1]}
            style={styles.remplissage}
          />
          {/* La marque seule est au centre exact de l'écran, comme sur l'écran
              natif ; le nom se pose dessous sans la déplacer. */}
          <View>
            <View style={styles.embleme}>
              <MarqueAnimee
                depart={depart}
                taille={MARQUE_PX}
                surFondSombre={mode === 'sombre'}
                onRencontre={surRencontre}
                onFini={surMarqueFinie}
              />
            </View>
            <Animated.View
              style={{
                ...styles.bloc,
                opacity: opaciteNom,
                transform: [{ translateY: monteeNom }],
              }}
            >
              <Texte variante="affiche" style={styles.nom}>
                LONLONBENU
              </Texte>
              <Texte variante="petit" style={styles.devise}>
                La chose de l’amour
              </Texte>
            </Animated.View>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  cadre: { flex: 1, backgroundColor: colors.fond },
  contenu: { flex: 1 },
  voile: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remplissage: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  embleme: { alignItems: 'center' },
  bloc: {
    position: 'absolute' as const,
    top: MARQUE_PX + espacements.lg,
    // Plus large que la marque : le nom ne doit pas passer à la ligne.
    left: -espacements.xxl,
    right: -espacements.xxl,
    alignItems: 'center',
    gap: espacements.xs,
  },
  nom: { letterSpacing: 2, color: colors.accentFonce },
  devise: { color: colors.texteDoux, fontStyle: 'italic' },
}));
