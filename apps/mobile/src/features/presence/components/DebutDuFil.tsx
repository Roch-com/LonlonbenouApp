import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { Carte, Texte } from '@/components/ui';
import { chrome, espacements } from '@/design/theme';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { useChat, useNombreDeVerification } from '../stores/chatStore';

/**
 * Ce qui précède le tout premier message : la vérification du chiffrement, et
 * l'invitation à écrire quand le fil est vide. Tant qu'il reste des messages
 * plus anciens à charger, c'est eux qu'on attend ici.
 *
 * L'invitation est ici plutôt qu'en `ListEmptyComponent`, que les listes
 * inversées savent retourner la tête en bas.
 */
export function DebutDuFil({
  aDesIllisibles,
  onChargerAnciens,
}: {
  aDesIllisibles: boolean;
  onChargerAnciens: () => void;
}) {
  const colors = useCouleurs();
  const autre = useAutre();
  const nombre = useNombreDeVerification();
  // Le cache scellé, pas le fil ouvert : pendant qu'on déchiffre, « rien
  // encore » serait faux.
  const vide = useChat((e) => e.messages.length === 0 && !!e.synchroniseeLe);
  const [verificationOuverte, setVerificationOuverte] = useState(false);

  const encore = useChat((e) => !!e.curseur);
  const chargement = useChat((e) => e.chargementAnciens);

  if (encore) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Charger les messages plus anciens"
        disabled={chargement}
        onPress={onChargerAnciens}
        style={styles.verification}
      >
        {chargement ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <Texte variante="meta" style={styles.centre}>
            Messages plus anciens
          </Texte>
        )}
      </Pressable>
    );
  }

  return (
    <View style={styles.bloc}>
      {nombre ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: verificationOuverte }}
          onPress={() => setVerificationOuverte((v) => !v)}
          style={styles.verification}
        >
          <Texte variante="meta" style={styles.centre}>
            Chiffré de bout en bout · toucher pour vérifier
          </Texte>
          {verificationOuverte ? (
            <Carte discrete>
              <Texte variante="sousTitre" style={styles.nombre}>
                {nombre}
              </Texte>
              <Texte variante="meta">
                Comparez ce nombre à voix haute avec {autre.prenom}. S’il diffère,
                quelqu’un s’est interposé.
              </Texte>
            </Carte>
          ) : null}
        </Pressable>
      ) : null}

      {aDesIllisibles ? (
        <Texte variante="meta" style={styles.centre}>
          Les messages d’avant une réinstallation ne s’ouvrent plus ici.
        </Texte>
      ) : null}

      {vide ? (
        <Texte variante="corpsDoux" style={[styles.centre, styles.vide]}>
          Rien encore. Le premier mot est souvent le plus simple.
        </Texte>
      ) : null}
    </View>
  );
}

const styles = stylesDynamiques((_: Theme) => ({
  bloc: { gap: espacements.md, marginBottom: espacements.md },
  verification: {
    minHeight: chrome.toucheMin,
    justifyContent: 'center',
    gap: espacements.xs,
  },
  centre: { textAlign: 'center' },
  nombre: { marginTop: espacements.xs, letterSpacing: 2 },
  vide: { marginVertical: espacements.xl },
}));
