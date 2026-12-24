import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { Avatar, Bouton, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements, rayons } from '@/design/theme';
import { usePortrait } from '@/lib/portraits';
import { useProfil } from '../stores/profilStore';
import { useMoi } from '../stores/sessionStore';
import { FeuillePhoto } from './FeuillePhoto';
import { PortraitEnGrand } from './PortraitEnGrand';

/** Mon portrait, à toucher pour le changer. Sert au profil et à l'inscription. */
export function ChoixPortrait({ taille }: { taille: number }) {
  const colors = useCouleurs();
  const moi = useMoi();
  const image = usePortrait(moi.id);
  const enCours = useProfil((e) => e.enCours);
  const erreur = useProfil((e) => e.erreur);
  const accesRefuse = useProfil((e) => e.accesRefuse);
  const choisirPhoto = useProfil((e) => e.choisirPhoto);
  const retirerPhoto = useProfil((e) => e.retirerPhoto);
  const oublierLErreur = useProfil((e) => e.oublierLErreur);

  const [feuille, setFeuille] = useState(false);
  const [enGrand, setEnGrand] = useState(false);

  // Une erreur d'hier n'a rien à faire sur l'écran d'aujourd'hui.
  useEffect(() => oublierLErreur, [oublierLErreur]);

  return (
    <View style={styles.portrait}>
      <Pressable
        onPress={() => setFeuille(true)}
        disabled={enCours}
        accessibilityRole="button"
        accessibilityLabel={image ? 'Changer ma photo' : 'Ajouter ma photo'}
        accessibilityState={{ busy: enCours }}
        style={({ pressed }) => pressed && styles.pressee}
      >
        <Avatar partenaire={moi} taille={taille} />
        <View style={styles.pastille}>
          {enCours ? (
            <ActivityIndicator size="small" color={colors.texteInverse} />
          ) : (
            <Feather name="camera" size={18} color={colors.texteInverse} />
          )}
        </View>
      </Pressable>
      {erreur ? (
        <Texte variante="petit" style={styles.erreur}>
          {erreur}
        </Texte>
      ) : null}
      {accesRefuse ? (
        <Bouton
          libelle="Ouvrir les réglages"
          ton="secondaire"
          pleineLargeur={false}
          onPress={() => void Linking.openSettings()}
        />
      ) : null}

      <FeuillePhoto
        visible={feuille}
        onFermer={() => setFeuille(false)}
        titre="Ma photo"
        presente={!!image}
        onChoisir={(source) => void choisirPhoto(source)}
        onRetirer={() => retirerPhoto()}
        retrait={{
          question: 'Supprimer votre photo ?',
          suite: 'Vos initiales la remplaceront.',
        }}
        onVoir={() => setEnGrand(true)}
      />
      {image ? (
        <PortraitEnGrand
          visible={enGrand}
          image={image}
          prenom={moi.prenom}
          onFermer={() => setEnGrand(false)}
        />
      ) : null}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  portrait: {
    alignItems: 'center',
    gap: espacements.md,
    paddingVertical: espacements.md,
  },
  pressee: { opacity: 0.85 },
  pastille: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 44,
    height: 44,
    borderRadius: rayons.rond,
    borderWidth: 3,
    borderColor: colors.fond,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  erreur: { textAlign: 'center' },
}));
