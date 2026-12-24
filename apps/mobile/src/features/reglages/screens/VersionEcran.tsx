import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Bouton, Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import { BoutonNouvelleVersion } from '../components/BoutonNouvelleVersion';
import { ConfirmationRedemarrage } from '../components/ConfirmationRedemarrage';
import { ListeNouveautes } from '../components/ListeNouveautes';
import { useMiseAJour } from '../hooks/useMiseAJour';
import { misesAJourActives, versionInstallee } from '../services/miseAJour';
import { useMisesAJour, type ResultatRecherche } from '../stores/miseAJourStore';

const RETOURS: Record<Exclude<ResultatRecherche, 'reussie'>, string> = {
  hors_ligne: 'Pas de connexion. Réessayez une fois en ligne.',
  echec: 'La recherche n’a pas abouti. Réessayez dans un instant.',
};

/** Pôle ⑥ — version installée et mises à jour. */
export function VersionEcran() {
  const { decision, prete, telechargement } = useMiseAJour();
  const enRecherche = useMisesAJour((e) => e.enRecherche);
  const verifieeLe = useMisesAJour((e) => e.derniereVerification);
  const rechercher = useMisesAJour((e) => e.rechercher);

  const [resultat, setResultat] = useState<ResultatRecherche>();
  const [confirmation, setConfirmation] = useState(false);

  const lancer = async () => {
    setResultat(undefined);
    setResultat(await rechercher());
  };

  const etat = !misesAJourActives
    ? 'Mises à jour inactives ici'
    : decision.sorte !== 'rien'
      ? `Version ${decision.version} disponible`
      : prete
        ? 'Mise à jour prête'
        : telechargement
          ? 'Téléchargement…'
          : enRecherche
            ? 'Recherche…'
            : verifieeLe
              ? 'À jour'
              : 'Pas encore vérifiée';

  return (
    <EcranModale section="Réglages" retour>
      <EnTete titre="Version et mises à jour" />

      <Carte>
        <View style={styles.bloc}>
          <View>
            <Texte variante="surtitre">Version {versionInstallee}</Texte>
            <Texte variante="sousTitre" accessibilityLiveRegion="polite">
              {etat}
            </Texte>
            {misesAJourActives && verifieeLe ? (
              <Texte variante="meta">
                Dernière vérification : {ilYA(verifieeLe)}
              </Texte>
            ) : null}
          </View>

          {decision.sorte !== 'rien' ? (
            <>
              <ListeNouveautes nouveautes={decision.nouveautes} />
              <BoutonNouvelleVersion lien={decision.lien} />
            </>
          ) : null}
          {prete ? (
            <Bouton
              libelle="Redémarrer"
              ton={decision.sorte === 'rien' ? 'principal' : 'secondaire'}
              onPress={() => setConfirmation(true)}
            />
          ) : null}
        </View>
      </Carte>

      {misesAJourActives ? (
        <View style={styles.recherche}>
          <Bouton
            libelle="Rechercher une mise à jour"
            ton="secondaire"
            icone="refresh-cw"
            enCours={enRecherche}
            onPress={() => void lancer()}
          />
          {resultat && resultat !== 'reussie' ? (
            <Texte
              variante="petit"
              style={styles.retour}
              accessibilityLiveRegion="polite"
            >
              {RETOURS[resultat]}
            </Texte>
          ) : null}
        </View>
      ) : null}

      <ConfirmationRedemarrage
        visible={confirmation}
        onFermer={() => setConfirmation(false)}
      />
    </EcranModale>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: espacements.md },
  recherche: { gap: espacements.sm },
  retour: { textAlign: 'center' },
});
