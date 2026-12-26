import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { fermerLesVideos, ouvrirVideo } from '../services/videos';
import { PhotoScellee } from './PhotoScellee';

interface Props {
  cle: Uint8Array | undefined;
  coupleId: string;
  id: string;
  etiquette: string;
  /** La page est à l'écran : une vidéo quittée s'arrête et se referme. */
  active: boolean;
  largeur: number;
  hauteur: number;
}

/** Une vidéo en plein écran. Son image tient la place pendant qu'elle s'ouvre. */
export function LecteurVideo({
  cle,
  coupleId,
  id,
  etiquette,
  active,
  largeur,
  hauteur,
}: Props) {
  const [adresse, setAdresse] = useState<string>();
  const [echec, setEchec] = useState(false);

  useEffect(() => {
    if (!cle || !active) return;
    let quittee = false;
    setEchec(false);
    ouvrirVideo(cle, coupleId, id)
      .then((uri) => (quittee ? fermerLesVideos() : setAdresse(uri)))
      .catch(() => !quittee && setEchec(true));
    return () => {
      quittee = true;
      setAdresse(undefined);
      fermerLesVideos();
    };
  }, [cle, coupleId, id, active]);

  const cadre = { width: largeur, height: hauteur };
  if (adresse) return <Lecture adresse={adresse} style={cadre} />;

  return (
    <View style={cadre}>
      <PhotoScellee
        cle={cle}
        coupleId={coupleId}
        id={id}
        taille="vignette"
        etiquette={etiquette}
        cadrage="contain"
        style={cadre}
      />
      <View style={styles.attente} accessibilityLiveRegion="polite">
        {echec ? (
          <Texte variante="corps" style={styles.echec}>
            Vidéo indisponible. Vérifiez votre connexion.
          </Texte>
        ) : active ? (
          <ActivityIndicator size="large" color="#FFFFFF" />
        ) : null}
      </View>
    </View>
  );
}

function Lecture({
  adresse,
  style,
}: {
  adresse: string;
  style: { width: number; height: number };
}) {
  const lecteur = useVideoPlayer(adresse, (l) => l.play());
  return <VideoView player={lecteur} style={style} contentFit="contain" />;
}

const styles = StyleSheet.create({
  attente: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: espacements.lg,
  },
  echec: { color: '#FFFFFF', textAlign: 'center' },
});
