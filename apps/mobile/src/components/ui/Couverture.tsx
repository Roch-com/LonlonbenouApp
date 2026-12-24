import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { MONO_DROITE, MONO_GAUCHE } from '@/components/chrome/traces';
import { useTheme } from '@/design/ThemeProvider';

interface Props {
  children: ReactNode;
  style?: ViewStyle | ViewStyle[];
  /** Côté du sceau en filigrane. Sans lui, la matière seule. */
  filigrane?: number;
  /**
   * `barre` : la teinte du haut, unie, quand une autre couverture la prolonge.
   * `suite` : cette autre couverture, qui repart de la même teinte.
   */
  raccord?: 'barre' | 'suite';
}

/**
 * La matière bleu nuit des en-têtes et du compteur.
 *
 * Elle reste sombre dans les deux thèmes. Le sceau déborde du cadre exprès :
 * entier, il se lirait comme un bouton.
 */
export function Couverture({ children, style, filigrane, raccord }: Props) {
  const { degrades, colors } = useTheme();
  return (
    <View
      style={[styles.cadre, { backgroundColor: degrades.couverture[0] }, style]}
    >
      {raccord === 'barre' ? null : (
        <LinearGradient
          colors={[...degrades.couverture]}
          start={{ x: 0, y: 0 }}
          end={{ x: raccord ? 0 : 0.6, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      )}
      {filigrane ? (
        <View
          pointerEvents="none"
          style={[
            styles.filigrane,
            { right: -filigrane * 0.3, bottom: -filigrane * 0.12 },
          ]}
        >
          <Svg width={filigrane} height={filigrane} viewBox="0 0 100 100">
            <Path d={MONO_GAUCHE} fillRule="evenodd" fill={colors.surCouverture} />
            <Path d={MONO_DROITE} fillRule="evenodd" fill={colors.surCouverture} />
          </Svg>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: { overflow: 'hidden' },
  filigrane: { position: 'absolute', opacity: 0.05 },
});
