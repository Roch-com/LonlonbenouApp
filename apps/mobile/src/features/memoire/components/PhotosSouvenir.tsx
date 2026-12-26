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
import { dureeLisible, type DureesVideos, type Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements, rayons } from '@/design/theme';
import { Texte } from '@/components/ui';
import { LecteurVideo } from './LecteurVideo';
import { PhotoScellee } from './PhotoScellee';

interface Props {
  cle: Uint8Array | undefined;
  coupleId: string;
  ids: readonly string[];
  /** Celles qui sont des vidéos, avec leur durée. */
  videos?: DureesVideos | undefined;
  titre: string;
}

/** Les photos d'un souvenir : une seule prend la place, plusieurs se partagent. */
export function PhotosSouvenir({ cle, coupleId, ids, videos = {}, titre }: Props) {
  const [ouverte, setOuverte] = useState<number>();
  const etiquette = (i: number) =>
    ids.length > 1
      ? `${titre}, ${videos[ids[i]!] ? 'vidéo' : 'photo'} ${i + 1} sur ${ids.length}`
      : `${videos[ids[i]!] ? 'Vidéo' : 'Photo'} : ${titre}`;

  return (
    <View style={styles.grille}>
      {ids.map((id, i) => {
        // Un nombre impair laisserait un trou : la première prend la largeur.
        const large = ids.length % 2 === 1 && i === 0;
        const duree = videos[id];
        return (
          <Pressable
            key={id}
            onPress={() => setOuverte(i)}
            accessibilityRole="button"
            accessibilityLabel={etiquette(i)}
            accessibilityHint={duree ? 'Lance la vidéo' : 'Ouvre la photo en grand'}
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
              taille={large && !duree ? 'pleine' : 'vignette'}
              etiquette={etiquette(i)}
              style={styles.photo}
            />
            {duree ? (
              <View style={styles.lecture} pointerEvents="none">
                <Feather name="play" size={14} color="#FFFFFF" />
                <Texte variante="petit" style={styles.duree}>
                  {dureeLisible(duree)}
                </Texte>
              </View>
            ) : null}
          </Pressable>
        );
      })}

      {ouverte !== undefined ? (
        <Visionneuse
          cle={cle}
          coupleId={coupleId}
          ids={ids}
          videos={videos}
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
  videos,
  depart,
  etiquette,
  onFermer,
}: {
  cle: Uint8Array | undefined;
  coupleId: string;
  ids: readonly string[];
  videos: DureesVideos;
  depart: number;
  etiquette: (i: number) => string;
  onFermer: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const marges = useSafeAreaInsets();
  const [page, setPage] = useState(depart);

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
          extraData={page}
          onMomentumScrollEnd={(e) =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / width))
          }
          renderItem={({ item, index }) =>
            videos[item] ? (
              <LecteurVideo
                cle={cle}
                coupleId={coupleId}
                id={item}
                etiquette={etiquette(index)}
                active={index === page}
                largeur={width}
                hauteur={height}
              />
            ) : (
              <PhotoScellee
                cle={cle}
                coupleId={coupleId}
                id={item}
                taille="pleine"
                etiquette={etiquette(index)}
                cadrage="contain"
                style={{ width, height }}
              />
            )
          }
        />
        <Pressable
          onPress={onFermer}
          accessibilityRole="button"
          accessibilityLabel="Fermer"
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
  lecture: {
    position: 'absolute',
    left: espacements.xs,
    bottom: espacements.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xxs,
    paddingHorizontal: espacements.xs,
    paddingVertical: espacements.xxs,
    borderRadius: rayons.sm,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  duree: { color: '#FFFFFF' },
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
