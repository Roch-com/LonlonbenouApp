import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { PHOTOS_PAR_SOUVENIR, type Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { choisirDesPhotos } from '../services/photos';
import { useCleDuCouple } from '../stores/souvenirsStore';
import { PhotoScellee } from './PhotoScellee';

interface Props {
  choisies: readonly string[];
  onChanger: (fichiers: string[]) => void;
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
      const nouvelles = await choisirDesPhotos(reste);
      onChanger([...new Set([...choisies, ...nouvelles])]);
    } catch {
      setErreur(true);
    }
  };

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
          {choisies.map((uri, i) => (
            <View key={uri} style={styles.case}>
              <Image
                source={{ uri }}
                style={styles.image}
                accessibilityLabel={`Photo choisie ${existantes.length + i + 1}`}
              />
              {fige ? null : (
                <Retrait
                  rang={existantes.length + i + 1}
                  onPress={() => onChanger(choisies.filter((u) => u !== uri))}
                />
              )}
            </View>
          ))}
        </View>
      ) : null}

      {reste > 0 ? (
        <Bouton
          libelle={total > 0 ? 'Ajouter une autre photo' : 'Ajouter des photos'}
          icone="image"
          ton="secondaire"
          disabled={fige}
          onPress={() => void choisir()}
        />
      ) : null}
      <Texte variante="meta">
        {erreur
          ? 'Galerie inaccessible. Vérifiez l’accès aux photos dans les réglages.'
          : `Jusqu’à ${PHOTOS_PAR_SOUVENIR} photos, visibles de vous deux seuls.`}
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
