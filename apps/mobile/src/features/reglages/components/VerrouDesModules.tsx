import { View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Bouton, Carte, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import {
  LIBELLES_VERROU,
  useVerrouModules,
  type ModuleVerrouillable,
} from '../stores/verrouModulesStore';
import { useVerrou } from '../stores/verrouStore';
import { LigneInterrupteur } from './LigneInterrupteur';

const MODULES: ModuleVerrouillable[] = ['confidences', 'presence'];

/**
 * Pôle ⑥ — réglage du verrou renforcé (§8.20 du cahier).
 *
 * Il exige qu'un code existe déjà : le verrou renforcé réutilise celui de
 * l'application plutôt que d'en inventer un second. Deux codes à retenir pour
 * une app ouverte tous les jours et un module ouvert une fois par mois, c'est
 * la garantie d'oublier le second — et un verrou dont on se retrouve exclu
 * n'est pas une protection.
 */
export function VerrouDesModules() {
  const router = useRouter();
  const codeDefini = useVerrou((e) => e.actif);
  const proteges = useVerrouModules((e) => e.proteges);
  const basculer = useVerrouModules((e) => e.basculerProtection);

  return (
    <>
      <Carte>
        <Texte variante="corps">
          Redemande le code à chaque retour dans ces parties.
        </Texte>
        <View style={styles.liste}>
          {MODULES.map((module) => {
            const { titre, detail } = LIBELLES_VERROU[module];
            return (
              <LigneInterrupteur
                key={module}
                libelle={titre}
                detail={detail}
                actif={proteges.includes(module)}
                desactive={!codeDefini}
                onChanger={(v) => basculer(module, v)}
              />
            );
          })}
        </View>
      </Carte>

      {!codeDefini ? (
        <Bouton
          libelle="Définir d’abord un code"
          ton="secondaire"
          onPress={() => router.push('/verrou')}
        />
      ) : null}
    </>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  liste: { marginTop: espacements.lg, gap: espacements.lg },
}));
