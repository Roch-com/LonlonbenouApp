import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { Texte } from '@/components/ui';
import { chrome, espacements, margeEcran } from '@/design/theme';
import { useChat } from '../stores/chatStore';

/**
 * Ce qui empêche d'écrire, juste sous l'en-tête.
 *
 * Hors de la liste à dessein : en tête du fil, « hors ligne » se trouvait à
 * des semaines de défilement du champ où l'on s'étonnait que rien ne parte.
 * Une seule alerte à la fois, la plus utile.
 */
export function AlertesConversation({ prenomAutre }: { prenomAutre: string }) {
  const colors = useCouleurs();
  const erreur = useChat((e) => e.erreur);
  const horsLigne = useChat((e) => e.horsLigne);
  const mienne = useChat((e) => e.cles?.mienne);
  const pret = useChat((e) => e.cles?.echangePret);
  const ailleurs = useChat((e) => e.cles?.ailleurs);
  const oublierErreur = useChat((e) => e.oublierErreur);
  const router = useRouter();

  if (ailleurs && !erreur && !horsLigne) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/sauvegarde')}
        style={({ pressed }) => [styles.bandeau, pressed && styles.presse]}
      >
        <Feather name="key" size={14} color={colors.accentFonce} />
        <Texte variante="petit" style={styles.texte}>
          Retrouver vos messages sur ce téléphone
        </Texte>
        <Feather name="chevron-right" size={16} color={colors.texteDoux} />
      </Pressable>
    );
  }

  const texte =
    erreur ??
    (horsLigne
      ? 'Hors ligne. Vos messages partiront au retour du réseau.'
      : pret
        ? undefined
        : mienne
          ? `${prenomAutre} n’a pas encore ouvert la conversation.`
          : 'Préparation de la conversation…');

  if (!texte) return null;

  return (
    <View style={styles.bandeau} accessibilityLiveRegion="polite">
      <Feather
        name={erreur ? 'alert-circle' : horsLigne ? 'wifi-off' : 'clock'}
        size={14}
        color={erreur ? colors.tendresse : colors.texteDoux}
      />
      <Texte variante="petit" style={[styles.texte, erreur && styles.erreur]}>
        {texte}
      </Texte>
      {erreur ? (
        <Pressable
          onPress={oublierErreur}
          accessibilityRole="button"
          accessibilityLabel="Masquer ce message"
          style={({ pressed }) => [styles.fermer, pressed && styles.presse]}
        >
          <Feather name="x" size={16} color={colors.texteDoux} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bandeau: {
    minHeight: chrome.toucheMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
    paddingHorizontal: margeEcran,
    backgroundColor: colors.fondNuance,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.bordure,
  },
  texte: { flex: 1, minWidth: 0, paddingVertical: espacements.xs },
  erreur: { color: colors.tendresse },
  fermer: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presse: { opacity: 0.6 },
}));
