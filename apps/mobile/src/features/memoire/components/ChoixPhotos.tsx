import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  DUREE_MAX_VIDEO_S,
  PHOTOS_PAR_SOUVENIR,
  type Theme,
} from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { videosPossibles } from '../services/moduleVideos';
import { choisirDesMedias, type MediaChoisi } from '../services/photos';
import { useCleDuCouple } from '../stores/souvenirsStore';
import { PhotoScellee } from './PhotoScellee';

interface Props {
  choisies: readonly MediaChoisi[];
  onChanger: (fichiers: MediaChoisi[]) => void;
  /** Photos déjà rangées dans le souvenir qu'on corrige. */
  existantes?: readonly string[];
  onRetirerExistante?: (id: string) => void;
  /** Pendant l'envoi : retirer une photo déjà partie n'aurait pas d'effet. */
  fige: boolean;
}

/** Choix des photos d'un souvenir. Rien ne bouge avant l'enregistrement. */
export function ChoixPhotos({
  choisies,
  onChanger,
  existantes = [],
  onRetirerExistante,
  fige,
}: Props) {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const cle = useCleDuCouple();
  const [erreur, setErreur] = useState(false);
  const total = existantes.length + choisies.length;
  const reste = PHOTOS_PAR_SOUVENIR - total;

  const choisir = async () => {
    setErreur(false);
    try {
      const nouvelles = await choisirDesMedias(reste);
      const deja = new Set(choisies.map((m) => m.uri));
      onChanger([...choisies, ...nouvelles.filter((m) => !deja.has(m.uri))]);
    } catch {
      setErreur(true);
    }
  };

  const coupee = choisies.some((m) => (m.video?.dureeS ?? 0) > DUREE_MAX_VIDEO_S);

  return (
    <View style={styles.bloc}>
      {total > 0 ? (
        <View style={styles.rangee}>
          {coupleId
            ? existantes.map((id, i) => (
                <View key={id} style={styles.case}>
                  <PhotoScellee
                    cle={cle}
                    coupleId={coupleId}
                    id={id}
                    taille="vignette"
                    etiquette={`Photo ${i + 1}`}
                    style={styles.image}
                  />
                  {fige || !onRetirerExistante ? null : (
                    <Retrait rang={i + 1} onPress={() => onRetirerExistante(id)} />
                  )}
                </View>
              ))
            : null}
          {choisies.map(({ uri, video }, i) => (
            <View key={uri} style={styles.case}>
              <Image
                source={{ uri: video?.apercu ?? uri }}
                style={styles.image}
                accessibilityLabel={`${video ? 'Vidéo' : 'Photo'} choisie ${existantes.length + i + 1}`}
              />
              {video ? (
                <View style={styles.marque} pointerEvents="none">
                  <Feather name="play" size={18} color="#FFFFFF" />
                </View>
              ) : null}
              {fige ? null : (
                <Retrait
                  rang={existantes.length + i + 1}
                  onPress={() => onChanger(choisies.filter((m) => m.uri !== uri))}
                />
              )}
            </View>
          ))}
        </View>
      ) : null}

      {reste > 0 ? (
        <Bouton
          libelle={
            videosPossibles
              ? 'Ajouter photos ou vidéos'
              : total > 0
                ? 'Ajouter une autre photo'
                : 'Ajouter des photos'
          }
          icone="image"
          ton="secondaire"
          disabled={fige}
          onPress={() => void choisir()}
        />
      ) : null}
      <Texte variante="meta">
        {erreur
          ? 'Galerie inaccessible. Vérifiez l’accès aux photos dans les réglages.'
          : coupee
            ? 'Seule la première minute de la vidéo sera gardée.'
            : `Jusqu’à ${PHOTOS_PAR_SOUVENIR}, visibles de vous deux seuls.`}
      </Texte>
    </View>
  );
}

function Retrait({ rang, onPress }: { rang: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Retirer la photo ${rang}`}
      hitSlop={10}
      style={styles.retirer}
    >
      <Feather name="x" size={14} color="#FFFFFF" />
    </Pressable>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bloc: { gap: espacements.xs },
  rangee: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
  case: { width: 72, height: 72 },
  image: {
    width: 72,
    height: 72,
    borderRadius: rayons.sm,
    backgroundColor: colors.fondNuance,
  },
  marque: {
    position: 'absolute',
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retirer: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
}));
