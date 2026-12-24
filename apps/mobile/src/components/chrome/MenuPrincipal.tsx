import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { FeuilleModale, LigneMenu, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';

interface Props {
  visible: boolean;
  onFermer: () => void;
}

/**
 * Le menu de l'app.
 *
 * La barre d'onglets ne peut porter que cinq destinations avant que les
 * libellés ne se tronquent ; tout le reste vivait auparavant enfoui à deux ou
 * trois niveaux, sans qu'aucun écran ne signale son existence. Ce menu est la
 * réponse : une liste unique, atteignable de n'importe quel onglet.
 *
 * Ce qu'il ne contient pas est aussi délibéré. La dissociation reste à
 * l'intérieur de « Mon compte » : un geste irréversible n'a pas sa place à un
 * toucher de distance, entre deux entrées anodines.
 */
export function MenuPrincipal({ visible, onFermer }: Props) {
  const router = useRouter();

  const etatSession = useSessionServeur((e) => e.etat);
  const coupleId = useSessionServeur((e) => e.coupleId);

  const connecte = etatSession === 'connecte';

  /** Fermer d'abord : sinon la feuille se referme par-dessus l'écran ouvert. */
  const aller = (chemin: string) => {
    onFermer();
    setTimeout(() => router.push(chemin as never), 60);
  };

  return (
    <FeuilleModale visible={visible} onFermer={onFermer} titre="Tout LONLONBENU">
      <View style={styles.groupe}>
        <Texte variante="surtitre">Votre espace</Texte>
        <LigneMenu
          icone="heart"
          ton="tendresse"
          libelle="Notre espace"
          detail="Nom, date et partages"
          onPress={() => aller('/nous')}
        />
        <LigneMenu
          icone="droplet"
          ton="tendresse"
          libelle="Cycle & fertilité"
          detail="Suivi et prévisions"
          onPress={() => aller('/cycle')}
        />
        <LigneMenu
          icone="sun"
          ton="or"
          libelle="Complicité"
          detail="Des rituels à deux"
          onPress={() => aller('/complicite')}
        />
        <LigneMenu
          icone="image"
          libelle="Ce qui reste"
          detail="Album, lieux et journal"
          onPress={() => aller('/memoire')}
        />
        <LigneMenu
          icone="trending-up"
          libelle="Croissance"
          detail="Axes, parcours et élan"
          onPress={() => aller('/croissance')}
        />
      </View>

      <View style={styles.separateur} />

      <View style={styles.groupe}>
        <LigneMenu
          icone="user"
          libelle="Mon compte"
          detail="Profil, sécurité, notifications, aide"
          onPress={() => aller('/reglages')}
        />
        {!connecte ? (
          <LigneMenu
            icone="log-in"
            libelle="Se connecter"
            detail="Pour partager à deux"
            onPress={() => aller('/connexion')}
          />
        ) : !coupleId ? (
          <LigneMenu
            icone="link"
            libelle="Relier nos comptes"
            detail="Avec un code"
            onPress={() => aller('/appairage')}
          />
        ) : null}
      </View>

      <View style={styles.separateur} />

      <View style={styles.groupe}>
        <LigneMenu
          icone="alert-circle"
          libelle="Envoyer un SOS"
          detail="Alerte immédiate"
          grave
          onPress={() => aller('/sos')}
        />
      </View>
    </FeuilleModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  groupe: { gap: espacements.xxs, paddingVertical: espacements.xs },
  separateur: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.bordure,
    marginVertical: espacements.xs,
  },
}));
