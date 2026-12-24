import { useState } from 'react';
import { View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useRouter } from 'expo-router';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { espacements } from '@/design/theme';
import { messageLisible } from '@/lib/api/erreurs';
import { useAutre } from '../stores/sessionStore';
import {
  ACCES_REVOQUES,
  dissocierLeCouple,
  repartirDeZero,
} from '../services/dissociation';

type Etape = 'explication' | 'confirmation' | 'faite';

/**
 * Pôle ⑥ — Dissociation de compte.
 *
 * Deux principes de rédaction, autant que de code : dire exactement ce qui va
 * se passer, et ne jamais tenter de retenir. Pas de « êtes-vous sûr, pensez à
 * tous ces souvenirs » : quelqu'un qui quitte une relation n'a pas à négocier
 * avec une application.
 */
export function DissociationEcran() {
  const router = useRouter();
  const autre = useAutre();
  const [etape, setEtape] = useState<Etape>('explication');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();

  const dissocier = async () => {
    setEnCours(true);
    setErreur(undefined);
    try {
      await dissocierLeCouple();
      setEtape('faite');
    } catch (cause) {
      setErreur(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  if (etape === 'faite') {
    return (
      <EcranModale section="Séparation">
        <EnTete surtitre="C’est fait" titre="Les accès sont coupés" />
        <Carte>
          <Texte variante="corps">
            Plus rien n’est accessible, ni pour vous ni pour {autre.prenom}.
          </Texte>
          <Texte variante="corpsDoux" style={styles.espace}>
            Prenez soin de vous.
          </Texte>
        </Carte>
        <Bouton
          libelle="Fermer"
          onPress={() => {
            router.dismissAll();
            repartirDeZero();
          }}
        />
      </EcranModale>
    );
  }

  return (
    <EcranModale section="Séparation" retour>
      <EnTete titre="Séparer vos deux comptes" />

      <Carte>
        <Texte variante="surtitre">Ce qui est révoqué, dans les deux sens</Texte>
        <View style={styles.liste}>
          {ACCES_REVOQUES.map((acces) => (
            <Texte key={acces} variante="corps">
              · {acces}
            </Texte>
          ))}
        </View>
        <Texte variante="corpsDoux" style={styles.espace}>
          La coupure est immédiate, et la même pour vous deux.
        </Texte>
      </Carte>

      <Carte>
        <Texte variante="surtitre">Ce qui disparaît</Texte>
        <Texte variante="corps" style={styles.espace}>
          Conversation, souvenirs, lettres et tout le reste deviennent illisibles,
          définitivement, y compris pour vous.
        </Texte>
        <Texte variante="corpsDoux" style={styles.espace}>
          Aucune sauvegarde, aucun retour en arrière. Gardez avant ce qui compte
          pour vous.
        </Texte>
      </Carte>

      {etape === 'explication' ? (
        <View style={styles.actions}>
          <Bouton
            libelle="J’ai lu, continuer"
            ton="secondaire"
            onPress={() => setEtape('confirmation')}
          />
          <Bouton libelle="Revenir" ton="discret" onPress={() => router.back()} />
        </View>
      ) : (
        <View style={styles.actions}>
          <Texte variante="corps" style={styles.question}>
            Dissocier maintenant ?
          </Texte>
          {erreur ? (
            <Texte variante="petit" style={styles.question}>
              {erreur} Ce téléphone n’a pas encore été vidé.
            </Texte>
          ) : null}
          <Bouton
            libelle="Dissocier nos comptes"
            ton="urgence"
            enCours={enCours}
            onPress={() => void dissocier()}
          />
          <Bouton
            libelle="Pas maintenant"
            ton="discret"
            disabled={enCours}
            onPress={() => setEtape('explication')}
          />
        </View>
      )}
    </EcranModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  liste: { marginTop: espacements.sm, gap: espacements.xs },
  espace: { marginTop: espacements.md },
  actions: { gap: espacements.sm },
  question: { textAlign: 'center', color: colors.texte },
}));
