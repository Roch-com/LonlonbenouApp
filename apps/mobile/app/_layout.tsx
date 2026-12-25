import { useEffect } from 'react';
import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import {
  CormorantGaramond_500Medium_Italic,
  CormorantGaramond_600SemiBold,
  useFonts,
} from '@expo-google-fonts/cormorant-garamond';
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
} from '@expo-google-fonts/manrope';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  FournisseurTheme,
  useContexteTheme,
  useCouleurs,
} from '@/design/ThemeProvider';
import { GardeVerrou } from '@/features/reglages/components/GardeVerrou';
import { GardeOnboarding } from '@/features/reglages/components/GardeOnboarding';
import { CoucheMiseAJour } from '@/features/reglages/components/CoucheMiseAJour';
import { configurerAffichagePush } from '@/features/reglages/services/affichagePush';
import { useInscriptionPush } from '@/features/reglages/hooks/useInscriptionPush';
import { useRepriseAuPremierPlan } from '@/features/reglages/hooks/useRepriseAuPremierPlan';
import { CoucheAnnuler } from '@/components/chrome/CoucheAnnuler';
import { Ouverture } from '@/components/chrome/Ouverture';
import { SynchroProfil } from '@/features/reglages/components/SynchroProfil';
import { CoucheAppel } from '@/features/presence/components/CoucheAppel';
import { demarrerLaSurveillance } from '@/lib/surveillance';
// Import pour effet de bord : les tâches d’arrière-plan doivent être définies
// au chargement du module. Le système peut réveiller l’application sans monter
// le moindre écran, et une tâche déclarée dans un composant n’existerait pas.
import '@/features/presence/services/tachesPosition';

// Hors du composant : l'initialisation doit précéder le premier rendu, sinon
// une erreur survenue pendant ce rendu — le cas le plus fréquent — échapperait
// au suivi.
const surveille = demarrerLaSurveillance();

/** Les pages de « Mon compte » : elles se suivent, elles glissent de côté. */
const PAGES_DU_COMPTE = [
  'adresse',
  'changer-mot-de-passe',
  'appareils',
  'sauvegarde',
  'verrou',
  'verrou-modules',
  'apparence',
  'questions',
  'exporter',
  'supprimer-compte',
] as const;

function DispositionRacine() {
  const colors = useCouleurs();
  const { theme } = useContexteTheme();
  const [policesPretes] = useFonts({
    CormorantGaramond_600SemiBold,
    CormorantGaramond_500Medium_Italic,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    // Les icônes avec les polices : chargées à la demande, elles laissaient un
    // carré vide au premier affichage.
    ...Feather.font,
    ...MaterialCommunityIcons.font,
  });

  useEffect(() => {
    configurerAffichagePush();
  }, []);

  // Réveille le serveur et renouvelle la session à chaque retour à l'écran.
  // Remplace la restauration au seul démarrage : après quelques heures en
  // arrière-plan, le jeton avait expiré et la première requête le découvrait.
  useRepriseAuPremierPlan();

  useInscriptionPush();

  return (
    <SafeAreaProvider>
      {/* Sous Android 15, le mode bord-à-bord empêche la fenêtre de se
          redimensionner quand le clavier monte : `KeyboardAvoidingView` n'y a
          plus aucun effet, et le champ de saisie disparaissait sous le clavier.
          Ce fournisseur rend la hauteur réelle du clavier, quel que soit le
          mode. */}
      <KeyboardProvider>
        <Ouverture prete={policesPretes}>
          <StatusBar style={theme.mode === 'sombre' ? 'light' : 'dark'} />
          <GardeVerrou>
            <GardeOnboarding>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.fond },
                }}
              >
                <Stack.Screen name="(tabs)" />
                <Stack.Screen
                  name="sos"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="transparence-score"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="reglages"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="connexion"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="appairage"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="cycle"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="notifications"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="memoire"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="qui-voit-quoi"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="profil"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="nous"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="complicite"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="mot-de-passe"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="version"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
                <Stack.Screen
                  name="presence-reglages"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_right',
                  }}
                />
                {PAGES_DU_COMPTE.map((page) => (
                  <Stack.Screen
                    key={page}
                    name={page}
                    options={{
                      presentation: 'modal',
                      animation: 'slide_from_right',
                    }}
                  />
                ))}
                <Stack.Screen
                  name="dissociation"
                  options={{
                    presentation: 'modal',
                    animation: 'slide_from_bottom',
                  }}
                />
              </Stack>
              {/* Par-dessus la pile : un appel entrant doit s'afficher quel
                  que soit l'écran ouvert. */}
              <CoucheAppel />
              <SynchroProfil />
              <CoucheAnnuler />
            </GardeOnboarding>
            {/* Hors de l'onboarding, qui parle lui aussi au serveur, mais sous le
                verrou. */}
            <CoucheMiseAJour />
          </GardeVerrou>
        </Ouverture>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

/**
 * `Sentry.wrap` capture les erreurs de rendu React, que les gestionnaires
 * globaux ne voient pas. Sans DSN, l'enveloppe est neutre — on la pose
 * inconditionnellement pour qu'activer le suivi ne demande qu'une variable
 * d'environnement, jamais un changement de code.
 */
/**
 * Le fournisseur de thème enveloppe tout, y compris l'écran d'attente des
 * polices : celui-ci peint un fond plein écran, et le peindre en clair avant
 * de basculer au sombre produirait un éclair blanc — désagréable de jour,
 * pénible de nuit.
 */
function Racine() {
  return (
    <FournisseurTheme>
      <DispositionRacine />
    </FournisseurTheme>
  );
}

export default surveille ? Sentry.wrap(Racine) : Racine;
