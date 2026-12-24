import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import type { Confidence } from '@lonlonbenu/shared';
import { Carte, FeuilleActions, Texte } from '@/components/ui';
import { BoutonActions } from '@/components/ui/BoutonActions';
import { espacements, rayons } from '@/design/theme';
import { ilYA } from '@/lib/temps';

interface Props {
  confidence: Confidence;
  /** Identite du serveur : c'est elle qui fait foi, pas la session locale. */
  moiId: string;
  prenomAutre: string;
  onLue: () => void;
  /** Sans emoji : retire la réaction. Absent hors ligne. */
  onReagir?: (emoji?: string) => Promise<boolean>;
  /** Chez soi seulement. Absent hors ligne. */
  onMasquer?: (masquee: boolean) => Promise<boolean>;
  erreur?: string | undefined;
}

/** Peu de choix, à dessein : une réaction accuse réception, elle ne répond pas. */
const REACTIONS = ['❤️', '🥰', '🥹', '🫶', '🙏', '🤗'];

export function CarteConfidence({
  confidence,
  moiId,
  prenomAutre,
  onLue,
  onReagir,
  onMasquer,
  erreur,
}: Props) {
  const [feuille, setFeuille] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const deMoi = confidence.auteurId === moiId;
  const nonLue = !deMoi && !confidence.luLe;
  const nom =
    confidence.titre ??
    (confidence.type === 'gratitude' ? 'Ce merci' : 'Cette lettre');

  useEffect(() => {
    if (nonLue) onLue();
  }, [nonLue, onLue]);

  const reagir = async (emoji: string) => {
    if (!onReagir || enCours) return;
    setEnCours(true);
    await onReagir(confidence.reaction === emoji ? undefined : emoji);
    setEnCours(false);
  };

  return (
    <Carte style={deMoi ? undefined : styles.recue}>
      <View style={styles.entete}>
        <Texte variante="surtitre" style={styles.qui}>
          {deMoi ? `À ${prenomAutre}` : `De ${prenomAutre}`}
        </Texte>
        {nonLue ? (
          <View style={styles.pastille}>
            <Texte variante="meta" style={styles.pastilleTexte}>
              nouveau
            </Texte>
          </View>
        ) : null}
        {onMasquer ? (
          <BoutonActions de={nom} onPress={() => setFeuille(true)} />
        ) : null}
      </View>

      {onMasquer ? (
        <FeuilleActions
          visible={feuille}
          onFermer={() => setFeuille(false)}
          titre={nom}
          // L'envoi reste définitif : on range chez soi, on ne reprend pas.
          sousTitre={`Toujours visible chez ${prenomAutre}`}
          actions={[
            confidence.masquee
              ? {
                  libelle: 'Afficher de nouveau',
                  icone: 'eye',
                  onPress: () => onMasquer(false),
                }
              : {
                  libelle: 'Masquer chez moi',
                  icone: 'eye-off',
                  onPress: () => onMasquer(true),
                },
          ]}
          erreur={erreur}
        />
      ) : null}

      {confidence.titre ? (
        <Texte variante="titre" style={styles.titre}>
          {confidence.titre}
        </Texte>
      ) : null}

      <Texte
        variante={confidence.type === 'gratitude' ? 'sousTitre' : 'corps'}
        style={styles.texte}
      >
        {confidence.texte}
      </Texte>

      <Texte variante="meta" style={styles.pied}>
        {confidence.envoyeeLe
          ? ilYA(confidence.envoyeeLe)
          : ilYA(confidence.creeLe)}
      </Texte>

      {deMoi && confidence.reaction ? (
        <Texte variante="petit" style={styles.recueDeLautre}>
          {confidence.reaction} {prenomAutre} a réagi
        </Texte>
      ) : null}

      {!deMoi && (onReagir || confidence.reaction) ? (
        <View style={styles.reactions}>
          {REACTIONS.map((emoji) => {
            const choisie = confidence.reaction === emoji;
            return (
              <Pressable
                key={emoji}
                disabled={!onReagir || enCours}
                onPress={() => void reagir(emoji)}
                accessibilityRole="button"
                accessibilityState={{ selected: choisie }}
                accessibilityLabel={
                  choisie ? `Retirer ma réaction ${emoji}` : `Réagir ${emoji}`
                }
                style={({ pressed }) => [
                  styles.reaction,
                  choisie && styles.choisie,
                  (pressed || enCours) && styles.estompee,
                ]}
              >
                <Text allowFontScaling={false} style={styles.emoji}>
                  {emoji}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  recue: {
    borderLeftWidth: 3,
    borderLeftColor: colors.tendresse,
  },
  entete: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espacements.sm,
  },
  qui: { flex: 1, minWidth: 0 },
  pastille: {
    paddingVertical: 2,
    paddingHorizontal: espacements.xs,
    borderRadius: rayons.rond,
    backgroundColor: colors.tendresseDouce,
  },
  pastilleTexte: { color: colors.tendresse },
  titre: { marginTop: espacements.xs },
  texte: { marginTop: espacements.xs },
  pied: { marginTop: espacements.sm },
  recueDeLautre: { marginTop: espacements.xs, color: colors.tendresse },
  reactions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: espacements.sm,
  },
  reaction: {
    width: 42,
    height: 42,
    borderRadius: rayons.rond,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  choisie: {
    backgroundColor: colors.tendresseDouce,
    borderColor: colors.tendresse,
  },
  estompee: { opacity: 0.6 },
  emoji: { fontSize: 20 },
}));
