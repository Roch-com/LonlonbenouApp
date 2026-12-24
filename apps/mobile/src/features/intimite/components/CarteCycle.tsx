import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { definitionPhase, quand, type Theme } from '@lonlonbenu/shared';
import { Carte, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';
import { jourLocal } from '@/lib/temps';
import {
  useSessionServeur,
  useServeurFaitAutorite,
} from '@/features/reglages/stores/sessionServeurStore';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { roueDepuisEtat } from './donneesRoue';
import { RoueCycle } from './RoueCycle';
import { ResumePartenaire } from './VuePartenaireCycle';
import { useCycle } from '../stores/cycleStore';

/**
 * Version compacte pour l'accueil. Comme partout, c'est le serveur qui a
 * décidé de la forme : la carte se contente de rendre ce qu'il a envoyé.
 */
export function CarteCycle() {
  const router = useRouter();
  const colors = useCouleurs();
  const autre = useAutre();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const connecte = useServeurFaitAutorite();

  const vue = useCycle((e) => e.vue);
  const charger = useCycle((e) => e.charger);

  useEffect(() => {
    if (connecte && coupleId && partenaireId) {
      void charger(coupleId, partenaireId);
    }
  }, [connecte, coupleId, partenaireId, charger]);

  if (!connecte || !vue) return null;

  if (vue.role === 'partenaire') {
    // Rien n'est partagé : l'accueil n'en fait pas un sujet.
    if (!vue.vue.partage) return null;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ouvrir le cycle de ${autre.prenom}`}
        onPress={() => router.push('/cycle')}
        style={({ pressed }) => pressed && styles.pressee}
      >
        <Carte compacte>
          <View style={styles.rangee}>
            <ResumePartenaire prenomAutre={autre.prenom} vue={vue.vue} />
            <Feather name="chevron-right" size={20} color={colors.texteDoux} />
          </View>
        </Carte>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Ouvrir mon cycle"
      onPress={() => router.push('/cycle')}
      style={({ pressed }) => pressed && styles.pressee}
    >
      <Carte compacte>
        <View style={styles.rangee}>
          {vue.etat ? (
            <RoueCycle cycle={roueDepuisEtat(vue.etat)} taille={56} compacte />
          ) : null}
          <View style={styles.texte}>
            <Texte variante="surtitre">Mon cycle</Texte>
            <Texte variante="corps">
              {vue.etat
                ? `${definitionPhase(vue.etat.phase).libelle} · jour ${vue.etat.jourDuCycle}`
                : 'Commencer mon carnet'}
            </Texte>
            {vue.etat ? (
              <Texte variante="petit">
                Prochaines règles estimées :{' '}
                {quand(vue.etat.prochainesReglesLe, jourLocal())}
              </Texte>
            ) : null}
          </View>
          <Feather name="chevron-right" size={20} color={colors.texteDoux} />
        </View>
      </Carte>
    </Pressable>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  pressee: { opacity: 0.85 },
  rangee: { flexDirection: 'row', alignItems: 'center', gap: espacements.md },
  texte: { flex: 1, minWidth: 0, gap: espacements.xxs },
}));
