import { useEffect, useRef } from 'react';
import { Animated, Pressable } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import {
  chrome,
  durees,
  espacements,
  ombres,
  polices,
  rayons,
} from '@/design/theme';
import { ErreurApi, messageLisible } from '@/lib/api/erreurs';
import { annulerLaSuppression, useSuppression } from '@/lib/suppression';
import { Texte } from './Texte';

/** « Dépense supprimée · Annuler », le temps de se raviser. */
export function BandeauAnnuler() {
  const proposee = useSuppression((e) => e.proposee);
  const echec = useSuppression((e) => e.echec);
  const apparition = useRef(new Animated.Value(0)).current;
  const cle = proposee?.id ?? (echec ? 'echec' : undefined);

  useEffect(() => {
    apparition.setValue(0);
    if (!cle) return;
    Animated.timing(apparition, {
      toValue: 1,
      duration: durees.rapide,
      useNativeDriver: true,
    }).start();
  }, [cle, apparition]);

  if (!cle) return null;

  return (
    <Animated.View
      style={[styles.bandeau, { opacity: apparition }]}
      accessibilityLiveRegion="polite"
    >
      <Texte variante="corps" numberOfLines={3} style={styles.texte}>
        {proposee?.libelle ?? raison(echec)}
      </Texte>
      {proposee ? (
        <Pressable
          onPress={annulerLaSuppression}
          accessibilityRole="button"
          accessibilityLabel="Annuler la suppression"
          style={({ pressed }) => [styles.bouton, pressed && styles.presse]}
        >
          <Texte variante="corps" style={styles.annuler}>
            Annuler
          </Texte>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const raison = (erreur: unknown): string =>
  erreur instanceof ErreurApi && erreur.genre === 'hors_ligne'
    ? 'Sans connexion, rien n’a été supprimé.'
    : messageLisible(erreur);

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bandeau: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingLeft: espacements.md,
    borderRadius: rayons.md,
    // L'encre du thème : il se détache du fond, clair ou sombre.
    backgroundColor: colors.texte,
    ...ombres.flottant,
  },
  texte: {
    flex: 1,
    minWidth: 0,
    paddingVertical: espacements.sm,
    paddingRight: espacements.sm,
    color: colors.fond,
  },
  bouton: {
    minHeight: chrome.toucheMin,
    justifyContent: 'center',
    paddingHorizontal: espacements.md,
  },
  presse: { opacity: 0.6 },
  annuler: { color: colors.fond, fontFamily: polices.corpsFort },
}));
