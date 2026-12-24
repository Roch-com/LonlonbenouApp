import { Switch, View } from 'react-native';
import { Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements } from '@/design/theme';

interface Props {
  libelle: string;
  detail?: string;
  actif: boolean;
  desactive?: boolean;
  onChanger: (actif: boolean) => void;
}

/** Un réglage qui s'allume ou s'éteint. */
export function LigneInterrupteur({
  libelle,
  detail,
  actif,
  desactive,
  onChanger,
}: Props) {
  const colors = useCouleurs();
  return (
    <View style={styles.ligne}>
      <View style={styles.texte}>
        <Texte variante="corps">{libelle}</Texte>
        {detail ? <Texte variante="petit">{detail}</Texte> : null}
      </View>
      <Switch
        value={actif}
        disabled={desactive}
        onValueChange={onChanger}
        trackColor={{ true: colors.accentDoux, false: colors.fondNuance }}
        thumbColor={actif ? colors.accent : undefined}
        accessibilityLabel={libelle}
      />
    </View>
  );
}

const styles = stylesDynamiques(() => ({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.md,
    minHeight: chrome.toucheMin,
  },
  texte: { flex: 1, minWidth: 0, gap: espacements.xxs },
}));
