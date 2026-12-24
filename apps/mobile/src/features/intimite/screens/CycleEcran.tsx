import { useCallback } from 'react';
import { AppState, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useFocusEffect, useRouter } from 'expo-router';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import {
  useSessionServeur,
  useServeurFaitAutorite,
} from '@/features/reglages/stores/sessionServeurStore';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { VuePartenaireCycle } from '../components/VuePartenaireCycle';
import { VuePorteuse } from '../components/VuePorteuse';
import { useCycle } from '../stores/cycleStore';

/**
 * Pôle ④ — Cycle & fertilité, adossé au serveur.
 *
 * C'est le serveur qui décide de la forme de la réponse selon qui demande.
 * L'écran ne choisit pas ce qu'il montre : il rend ce qu'il a reçu.
 */
export function CycleEcran() {
  const router = useRouter();
  const autre = useAutre();

  const etatSession = useSessionServeur((e) => e.etat);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const connecte = useServeurFaitAutorite();

  const vue = useCycle((e) => e.vue);
  const chargement = useCycle((e) => e.chargement);
  const horsLigne = useCycle((e) => e.horsLigne);
  const erreur = useCycle((e) => e.erreur);
  const synchroniseeLe = useCycle((e) => e.synchroniseeLe);
  const charger = useCycle((e) => e.charger);
  const declarer = useCycle((e) => e.declarer);

  // Relecture tant que l’écran est ouvert, et pas seulement au montage : la
  // phase avance, le niveau de partage se change depuis l’autre téléphone, et
  // rien ici ne l’apprendrait autrement.
  //
  // Une lecture à chaque fois qu'on ouvre l'écran, et rien entre-temps.
  useFocusEffect(
    useCallback(() => {
      if (!connecte || !coupleId || !partenaireId) return;

      let vivant = true;
      const relire = () => {
        if (vivant && AppState.currentState === 'active') {
          void charger(coupleId, partenaireId);
        }
      };

      // Une seule lecture, à l'ouverture de l'écran.
      //
      // Un sondage toutes les vingt secondes tournait ici. Le cycle ne change
      // pas pendant qu'on le regarde : une saisie de la partenaire arrive au
      // rythme d'une par jour, pas de trois par minute. En face, chaque
      // requête repoussait de cinq minutes la mise en veille de la base —
      // l'écran laissé ouvert la tenait éveillée pour rien.
      relire();
      return () => {
        vivant = false;
      };
    }, [connecte, coupleId, partenaireId, charger]),
  );

  if (etatSession === 'anonyme') {
    return (
      <EcranModale section="Cycle">
        <EnTete titre="Cycle" />
        <Carte>
          <Texte variante="corpsDoux">
            Connectez-vous pour suivre un cycle.
          </Texte>
          <View style={styles.actions}>
            <Bouton
              libelle="Se connecter"
              onPress={() => router.push('/connexion')}
            />
            <Bouton libelle="Fermer" ton="discret" onPress={() => router.back()} />
          </View>
        </Carte>
      </EcranModale>
    );
  }

  if (etatSession === 'connecte' && !coupleId) {
    return (
      <EcranModale section="Cycle">
        <EnTete titre={`Il manque ${autre.prenom}`} />
        <Carte>
          <Texte variante="corpsDoux">
            Reliez vos comptes avec un code, une seule fois.
          </Texte>
          <View style={styles.actions}>
            <Bouton
              libelle="Relier nos comptes"
              onPress={() => router.push('/appairage')}
            />
            <Bouton libelle="Fermer" ton="discret" onPress={() => router.back()} />
          </View>
        </Carte>
      </EcranModale>
    );
  }

  if (!connecte || (chargement && !vue)) {
    return (
      <EcranModale section="Cycle">
        <Carte discrete>
          <Texte variante="corpsDoux">Lecture du cycle…</Texte>
        </Carte>
      </EcranModale>
    );
  }

  // Trois absences bien distinctes, et une seule autorise à se déclarer.
  const raison =
    vue?.role === 'partenaire' && !vue.vue.partage ? vue.vue.raison : undefined;

  return (
    <EcranModale section="Cycle">
      <EnTete
        titre={
          vue?.role === 'porteuse'
            ? 'Mon cycle'
            : raison === 'non_declare'
              ? 'Cycle'
              : `Le cycle de ${autre.prenom}`
        }
      />

      {horsLigne ? (
        <Carte discrete>
          <Texte variante="petit">
            Hors ligne{synchroniseeLe ? ` · à jour ${ilYA(synchroniseeLe)}` : ''}.
          </Texte>
        </Carte>
      ) : null}

      {erreur ? (
        <Carte discrete>
          <Texte variante="petit" style={styles.erreur}>
            {erreur}
          </Texte>
        </Carte>
      ) : null}

      {raison === 'non_declare' ? (
        <Carte>
          <Texte variante="titre">Qui suit un cycle ?</Texte>
          <Texte variante="corpsDoux" style={styles.intro}>
            Cette personne décidera seule de ce qui est partagé.
          </Texte>
          <View style={styles.actions}>
            <Bouton
              libelle="C’est moi"
              onPress={() => void declarer(coupleId!, partenaireId!, partenaireId!)}
            />
            <Texte variante="meta">
              Si c’est {autre.prenom}, cela se déclare depuis son téléphone.
            </Texte>
          </View>
        </Carte>
      ) : null}

      {raison === 'sans_partage' ? (
        <Carte>
          <Texte variante="titre">{autre.prenom} suit son cycle ici</Texte>
          <Texte variante="corpsDoux" style={styles.intro}>
            Rien n’est partagé pour l’instant. Ce choix n’appartient qu’à elle.
          </Texte>
        </Carte>
      ) : null}

      {raison === 'sans_donnees' ? (
        <Carte>
          <Texte variante="titre">Rien à afficher pour l’instant</Texte>
          <Texte variante="corpsDoux" style={styles.intro}>
            {autre.prenom} partage son cycle. Aucune date n’est encore saisie.
          </Texte>
        </Carte>
      ) : null}

      {vue?.role === 'porteuse' ? (
        <VuePorteuse
          coupleId={coupleId!}
          moiId={partenaireId!}
          vue={vue}
          lectureSeule={horsLigne}
        />
      ) : null}

      {vue?.role === 'partenaire' && vue.vue.partage ? (
        <VuePartenaireCycle prenomAutre={autre.prenom} vue={vue.vue} />
      ) : null}
    </EcranModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  actions: { gap: espacements.sm, marginTop: espacements.lg },
  intro: { marginTop: espacements.xs },
  erreur: { color: colors.tendresse },
}));
