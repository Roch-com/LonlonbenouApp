import { useState } from 'react';
import {
  FlatList,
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
import { espacements, rayons } from '@/design/theme';
import { PhotoScellee } from './PhotoScellee';

interface Props {
  cle: Uint8Array | undefined;
  coupleId: string;
  ids: readonly string[];
  titre: string;
}

/** Les photos d'un souvenir : une seule prend la place, plusieurs se partagent. */
export function PhotosSouvenir({ cle, coupleId, ids, titre }: Props) {
  const [ouverte, setOuverte] = useState<number>();
  const etiquette = (i: number) =>
    ids.length > 1
      ? `${titre}, photo ${i + 1} sur ${ids.length}`
      : `Photo : ${titre}`;

  return (
    <View style={styles.grille}>
      {ids.map((id, i) => {
        // Un nombre impair laisserait un trou : la première prend la largeur.
        const large = ids.length % 2 === 1 && i === 0;
        return (
          <Pressable
            key={id}
            onPress={() => setOuverte(i)}
            accessibilityRole="button"
            accessibilityLabel={etiquette(i)}
            accessibilityHint="Ouvre la photo en grand"
            style={({ pressed }) => [
              large ? styles.large : styles.demie,
              pressed && styles.enfoncee,
            ]}
          >
            <PhotoScellee
              cle={cle}
              coupleId={coupleId}
              id={id}
              // Pleine largeur, la vignette se verrait.
              taille={large ? 'pleine' : 'vignette'}
              etiquette={etiquette(i)}
              style={styles.photo}
            />
          </Pressable>
        );
      })}

      {ouverte !== undefined ? (
        <Visionneuse
          cle={cle}
          coupleId={coupleId}
          ids={ids}
          depart={ouverte}
          etiquette={etiquette}
          onFermer={() => setOuverte(undefined)}
        />
      ) : null}
    </View>
  );
}

function Visionneuse({
  cle,
  coupleId,
  ids,
  depart,
  etiquette,
  onFermer,
}: {
  cle: Uint8Array | undefined;
  coupleId: string;
  ids: readonly string[];
  depart: number;
  etiquette: (i: number) => string;
  onFermer: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const marges = useSafeAreaInsets();

  return (
    <Modal
      visible
      animationType="fade"
      onRequestClose={onFermer}
      statusBarTranslucent
    >
      <StatusBar barStyle="light-content" />
      <View style={styles.fondNoir}>
        <FlatList
          data={ids}
          horizontal
          pagingEnabled
          initialScrollIndex={depart}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={(id) => id}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <PhotoScellee
              cle={cle}
              coupleId={coupleId}
              id={item}
              taille="pleine"
              etiquette={etiquette(index)}
              cadrage="contain"
              style={{ width, height }}
            />
          )}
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

const styles = stylesDynamiques(({ colors }: Theme) => ({
  grille: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacements.xs,
    marginTop: espacements.md,
  },
  large: { width: '100%', aspectRatio: 4 / 3 },
  demie: { flexGrow: 1, flexBasis: '45%', aspectRatio: 1 },
  enfoncee: { opacity: 0.85 },
  photo: {
    flex: 1,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
  },
  // Le noir, quel que soit le thème : c'est la photo qu'on regarde.
  fondNoir: { flex: 1, backgroundColor: '#000000' },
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
