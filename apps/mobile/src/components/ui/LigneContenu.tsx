import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, polices, rayons } from '@/design/theme';
import { Jeton } from './Jeton';
import { Texte } from './Texte';

/** Au-delà, la question se referme : elle ne doit pas attendre un doigt égaré. */
const DELAI_CONFIRMATION_MS = 4000;

interface Props {
  emoji?: string;
  icone?: keyof typeof Feather.glyphMap;
  titre: string;
  detail?: string;
  /** À droite du titre : un montant, par exemple. */
  valeur?: string;
  /** Sous le détail, aligné sur le texte. */
  children?: ReactNode;
  onRetirer?: () => void;
  /** Le verbe demandé en confirmation. */
  verbe?: string;
}

/**
 * Une entrée de liste : agenda, sorties, album, dépenses, lieux.
 *
 * Le retrait se fait en deux touchers. Le premier bouton est discret, et rien
 * de ce que le couple a écrit ne doit disparaître sur un effleurement.
 */
export function LigneContenu({
  emoji,
  icone,
  titre,
  detail,
  valeur,
  children,
  onRetirer,
  verbe = 'Retirer',
}: Props) {
  const colors = useCouleurs();
  const [confirme, setConfirme] = useState(false);

  useEffect(() => {
    if (!confirme) return;
    const minuterie = setTimeout(() => setConfirme(false), DELAI_CONFIRMATION_MS);
    return () => clearTimeout(minuterie);
  }, [confirme]);

  return (
    <View style={styles.ligne}>
      {emoji || icone ? (
        <Jeton {...(emoji ? { emoji } : {})} {...(icone ? { icone } : {})} />
      ) : null}

      <View style={styles.textes}>
        <View style={styles.rangee}>
          <Texte variante="corps" style={styles.titre}>
            {titre}
          </Texte>
          {valeur ? (
            <Texte variante="corps" style={styles.valeur}>
              {valeur}
            </Texte>
          ) : null}
        </View>
        {detail ? <Texte variante="petit">{detail}</Texte> : null}
        {children}
      </View>

      {onRetirer ? (
        confirme ? (
          <Pressable
            onPress={() => {
              setConfirme(false);
              onRetirer();
            }}
            accessibilityRole="button"
            accessibilityLabel={`${verbe} ${titre}, confirmer`}
            hitSlop={6}
            style={({ pressed }) => [styles.confirmer, pressed && styles.pressee]}
          >
            <Texte variante="petit" style={styles.confirmerTexte}>
              {verbe} ?
            </Texte>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setConfirme(true)}
            accessibilityRole="button"
            accessibilityLabel={`${verbe} ${titre}`}
            style={({ pressed }) => [styles.retirer, pressed && styles.pressee]}
          >
            <Feather name="x" size={18} color={colors.texteVoile} />
          </Pressable>
        )
      ) : null}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  ligne: { flexDirection: 'row', alignItems: 'flex-start', gap: espacements.sm },
  textes: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    justifyContent: 'center',
    gap: 2,
  },
  rangee: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: espacements.sm,
  },
  titre: { flex: 1, minWidth: 0, fontFamily: polices.corpsMoyen },
  valeur: { fontFamily: polices.corpsFort },
  retirer: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    marginRight: -espacements.sm,
    marginTop: -2,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmer: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: espacements.sm,
    borderRadius: rayons.rond,
    backgroundColor: colors.tendresseDouce,
  },
  confirmerTexte: { color: colors.tendresse, fontFamily: polices.corpsFort },
  pressee: { opacity: 0.6 },
}));
