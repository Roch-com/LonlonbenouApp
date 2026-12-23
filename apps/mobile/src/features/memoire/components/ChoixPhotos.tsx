import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { PHOTOS_PAR_SOUVENIR, type Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';
import { choisirDesPhotos } from '../services/photos';

interface Props {
  choisies: readonly string[];
  onChanger: (fichiers: string[]) => void;
  /** Pendant l'envoi : retirer une photo déjà partie n'aurait pas d'effet. */
  fige: boolean;
}

/** Choix des photos d'un souvenir, avant de l'enregistrer. */
export function ChoixPhotos({ choisies, onChanger, fige }: Props) {
  const [erreur, setErreur] = useState(false);
  const reste = PHOTOS_PAR_SOUVENIR - choisies.length;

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
      {choisies.length > 0 ? (
        <View style={styles.rangee}>
          {choisies.map((uri, i) => (
            <View key={uri} style={styles.case}>
              <Image
                source={{ uri }}
                style={styles.image}
                accessibilityLabel={`Photo choisie ${i + 1}`}
              />
              {fige ? null : (
                <Pressable
                  onPress={() => onChanger(choisies.filter((u) => u !== uri))}
                  accessibilityRole="button"
                  accessibilityLabel={`Retirer la photo ${i + 1}`}
                  hitSlop={10}
                  style={styles.retirer}
                >
                  <Feather name="x" size={14} color="#FFFFFF" />
                </Pressable>
              )}
            </View>
          ))}
        </View>
      ) : null}

      {reste > 0 ? (
        <Bouton
          libelle={
            choisies.length > 0 ? 'Ajouter une autre photo' : 'Ajouter des photos'
          }
          icone="image"
          ton="secondaire"
          disabled={fige}
          onPress={() => void choisir()}
        />
      ) : null}
      <Texte variante="meta">
        {erreur
          ? 'La galerie n’a pas pu s’ouvrir. Vérifiez l’accès aux photos dans les réglages du téléphone.'
          : `Jusqu’à ${PHOTOS_PAR_SOUVENIR} photos. Vous seuls pouvez les voir.`}
      </Texte>
    </View>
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
