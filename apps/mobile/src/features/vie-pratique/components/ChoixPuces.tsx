import { StyleSheet, View } from 'react-native';
import { Puce, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';

interface Props<T> {
  etiquette?: string;
  options: readonly { code: T; libelle: string; emoji?: string }[];
  valeur: T;
  onChoisir: (code: T) => void;
}

/** Un choix parmi quelques-uns, en pastilles. */
export function ChoixPuces<T extends string | number | undefined>({
  etiquette,
  options,
  valeur,
  onChoisir,
}: Props<T>) {
  return (
    <View style={styles.bloc}>
      {etiquette ? <Texte variante="petit">{etiquette}</Texte> : null}
      <View style={styles.puces}>
        {options.map((option) => (
          <Puce
            key={String(option.code)}
            libelle={option.libelle}
            {...(option.emoji ? { emoji: option.emoji } : {})}
            active={valeur === option.code}
            onPress={() => onChoisir(option.code)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: espacements.xs },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
});
