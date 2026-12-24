import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { jalonFait, quand, type Jalon, type Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { Texte } from '@/components/ui';
import { chrome, espacements } from '@/design/theme';

interface Props {
  jalons: readonly Jalon[];
  prenomDe: (id: string | undefined) => string | undefined;
  onCocher: (jalonId: string, fait: boolean) => void;
  onOuvrir: (jalonId: string) => void;
}

/** Les étapes d'un projet : la case coche, la ligne ouvre l'étape. */
export function EtapesProjet({ jalons, prenomDe, onCocher, onOuvrir }: Props) {
  const colors = useCouleurs();
  const maintenant = new Date().toISOString();

  if (jalons.length === 0) {
    return (
      <Texte variante="corpsDoux">Découpez le projet en petites étapes.</Texte>
    );
  }

  return (
    <View>
      {jalons.map((jalon) => {
        const fait = jalonFait(jalon);
        return (
          <View key={jalon.id} style={styles.etape}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={jalon.titre}
              accessibilityState={{ checked: fait }}
              onPress={() => onCocher(jalon.id, !fait)}
              style={({ pressed }) => [styles.zoneCase, pressed && styles.pressee]}
            >
              <View style={[styles.case, fait && styles.caseCochee]}>
                {fait ? (
                  <Feather name="check" size={14} color={colors.texteInverse} />
                ) : null}
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ouvrir l’étape ${jalon.titre}`}
              onPress={() => onOuvrir(jalon.id)}
              style={({ pressed }) => [styles.ligne, pressed && styles.pressee]}
            >
              <View style={styles.textes}>
                <Texte variante="corps" style={fait ? styles.fait : undefined}>
                  {jalon.titre}
                </Texte>
                <Texte variante="meta">
                  {[
                    jalon.echeance ? quand(jalon.echeance, maintenant) : undefined,
                    jalon.assigneA ? prenomDe(jalon.assigneA) : 'à deux',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Texte>
              </View>
              <Feather name="chevron-right" size={18} color={colors.texteVoile} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  etape: { flexDirection: 'row', alignItems: 'center' },
  zoneCase: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    justifyContent: 'center',
  },
  case: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.accentDoux,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caseCochee: { backgroundColor: colors.accent, borderColor: colors.accent },
  ligne: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xs,
  },
  textes: { flex: 1, minWidth: 0 },
  fait: { color: colors.texteDoux, textDecorationLine: 'line-through' },
  pressee: { opacity: 0.6 },
}));
