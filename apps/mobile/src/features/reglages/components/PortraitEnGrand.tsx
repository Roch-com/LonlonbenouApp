import {
  Image,
  Modal,
  Pressable,
  StatusBar,
  useWindowDimensions,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';

interface Props {
  visible: boolean;
  image: string;
  prenom: string;
  onFermer: () => void;
}

/** Le portrait seul, sur toute la largeur. */
export function PortraitEnGrand({ visible, image, prenom, onFermer }: Props) {
  const { width, height } = useWindowDimensions();
  const marges = useSafeAreaInsets();
  const cote = Math.min(width, height);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onFermer}
      statusBarTranslucent
    >
      <StatusBar barStyle="light-content" />
      <View style={styles.fond}>
        <Image
          source={{ uri: image }}
          fadeDuration={0}
          accessibilityLabel={`Portrait de ${prenom}`}
          style={{ width: cote, height: cote }}
        />
        <Pressable
          onPress={onFermer}
          accessibilityRole="button"
          accessibilityLabel="Fermer la photo"
          hitSlop={12}
          style={[styles.fermer, { top: marges.top + espacements.sm }]}
        >
          <Feather name="x" size={24} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  // Le noir, quel que soit le thème : c'est la photo qu'on regarde.
  fond: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  fermer: {
    position: 'absolute',
    right: espacements.md,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
}));
