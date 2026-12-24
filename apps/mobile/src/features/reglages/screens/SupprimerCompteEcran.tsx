import { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { messageLisible } from '@/lib/api/erreurs';
import { supprimerLeCompte } from '../api/compte.api';
import { repartirDeZero, viderCeTelephone } from '../services/dissociation';
import { useSessionServeur } from '../stores/sessionServeurStore';

/**
 * Pôle ⑥ — droit à l'effacement (§8.18 du cahier).
 *
 * Double confirmation. La page annonce l'effacement et ce qu'il fait au
 * couple ; la boîte de dialogue ne fait que retenir un toucher égaré.
 */
export function SupprimerCompteEcran() {
  const router = useRouter();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const seDeconnecter = useSessionServeur((e) => e.seDeconnecter);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string>();

  const supprimer = async () => {
    setEnCours(true);
    setErreur(undefined);
    try {
      await supprimerLeCompte();
      // La session n'a plus de compte derrière elle : la fermer évite un écran
      // qui interroge un serveur pour lequel on n'existe plus.
      await viderCeTelephone();
      await seDeconnecter();
      router.dismissAll();
      repartirDeZero();
    } catch (cause) {
      setErreur(messageLisible(cause));
    } finally {
      setEnCours(false);
    }
  };

  const confirmer = () =>
    Alert.alert(
      'Supprimer définitivement ?',
      'Rien ne permet de revenir en arrière.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer définitivement',
          style: 'destructive',
          onPress: () => void supprimer(),
        },
      ],
    );

  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Supprimer mon compte" />
      <Carte>
        <Texte variante="surtitre">Ce qui disparaît</Texte>
        <Texte variante="corps">
          Votre compte, vos appareils et vos réglages, pour toujours.
        </Texte>
      </Carte>
      {coupleId ? (
        <Carte>
          <Texte variante="surtitre">Et votre espace commun</Texte>
          <Texte variante="corps">
            Vos comptes seront d’abord séparés : conversation, axes, cycle et agenda
            seront détruits pour vous deux. Votre partenaire en sera prévenu·e.
          </Texte>
        </Carte>
      ) : null}
      <Bouton
        libelle="Supprimer mon compte"
        ton="urgence"
        enCours={enCours}
        onPress={confirmer}
      />
      <Bouton
        libelle="Exporter mes données d’abord"
        ton="discret"
        disabled={enCours}
        onPress={() => router.push('/exporter')}
      />
      {erreur ? (
        <Texte variante="petit" accessibilityLiveRegion="polite">
          {erreur}
        </Texte>
      ) : null}
    </EcranModale>
  );
}
