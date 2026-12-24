import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { Avatar, Carte, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';
import { useMoi } from '../stores/sessionStore';

/** Mon portrait en tête des réglages : la porte d'entrée de « Mon profil ». */
export function ResumeProfil() {
  const colors = useCouleurs();
  const router = useRouter();
  const moi = useMoi();

  return (
    <Pressable
      onPress={() => router.push('/profil')}
      accessibilityRole="button"
      accessibilityLabel={`${moi.prenom}, mon profil`}
    >
      <Carte>
        <View style={styles.rangee}>
          <Avatar partenaire={moi} taille={56} />
          <View style={styles.identite}>
            <Texte variante="titre" numberOfLines={1}>
              {moi.prenom}
            </Texte>
            <Texte variante="petit">Mon profil</Texte>
          </View>
          <Feather name="chevron-right" size={20} color={colors.texteVoile} />
        </View>
      </Carte>
    </Pressable>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  rangee: { flexDirection: 'row', alignItems: 'center', gap: espacements.md },
  identite: { flex: 1, gap: espacements.xxs },
}));
