import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Bouton, FeuilleModale } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useHydratation } from '@/lib/useHydratation';
import { useAppels } from '@/features/presence/stores/appelStore';
import { useMiseAJour } from '../hooks/useMiseAJour';
import { useMisesAJour } from '../stores/miseAJourStore';
import { useSession } from '../stores/sessionStore';
import { BandeauMiseAJour } from './BandeauMiseAJour';
import { BoutonNouvelleVersion } from './BoutonNouvelleVersion';
import { ConfirmationRedemarrage } from './ConfirmationRedemarrage';
import { ListeNouveautes } from './ListeNouveautes';
import { VersionExigee } from './VersionExigee';

/** Le temps que l'ouverture animée s'efface : une feuille passerait devant elle. */
const CALME_MS = 4000;

/**
 * Le bandeau ne se montre que là où il ne couvre rien : pas dans la
 * conversation, où il tomberait sur le champ de saisie.
 */
const ONGLETS_DU_BANDEAU = [
  '/',
  '/presence',
  '/pratique',
  '/confidences',
  '/croissance',
];

/** Cherche les mises à jour, et les annonce au bon moment. */
export function CoucheMiseAJour() {
  const router = useRouter();
  const chemin = usePathname();
  const pret = useHydratation(useMisesAJour);
  const rechercherSiBesoin = useMisesAJour((e) => e.rechercherSiBesoin);
  const reporter = useMisesAJour((e) => e.reporter);
  const bandeauTu = useMisesAJour((e) => e.bandeauTu);
  const taireLeBandeau = useMisesAJour((e) => e.taireLeBandeau);
  const enAppel = useAppels((e) => e.appel !== undefined);
  const onboardingFait = useSession((e) => e.onboardingFait);
  const { decision, prete, idPrete } = useMiseAJour();

  const [calme, setCalme] = useState(false);
  const [confirmation, setConfirmation] = useState(false);

  useEffect(() => {
    const minuterie = setTimeout(() => setCalme(true), CALME_MS);
    return () => clearTimeout(minuterie);
  }, []);

  useEffect(() => {
    // Relu du disque d'abord : la date de la dernière recherche y est.
    if (!pret) return;
    rechercherSiBesoin();
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') rechercherSiBesoin();
    });
    return () => abonnement.remove();
  }, [pret, rechercherSiBesoin]);

  // Rien ne passe devant un appel ni devant un SOS.
  if (!pret || enAppel || chemin === '/sos') return null;

  if (decision.sorte === 'exiger') {
    return (
      <VersionExigee
        lien={decision.lien}
        {...(onboardingFait ? { onSos: () => router.push('/sos') } : {})}
      />
    );
  }

  if (!onboardingFait) return null;

  const bandeau =
    prete && bandeauTu !== idPrete && ONGLETS_DU_BANDEAU.includes(chemin);

  return (
    <>
      {bandeau ? (
        <BandeauMiseAJour
          onRedemarrer={() => setConfirmation(true)}
          onFermer={() => taireLeBandeau(idPrete)}
        />
      ) : null}

      <ConfirmationRedemarrage
        visible={confirmation}
        onFermer={() => setConfirmation(false)}
      />

      {decision.sorte === 'proposer' ? (
        <FeuilleModale
          visible={calme && chemin === '/' && !confirmation}
          onFermer={reporter}
          titre="Nouvelle version disponible"
          sousTitre={`Version ${decision.version}`}
        >
          <View style={{ gap: espacements.sm }}>
            <ListeNouveautes nouveautes={decision.nouveautes} />
            <BoutonNouvelleVersion lien={decision.lien} onOuvert={reporter} />
            <Bouton libelle="Plus tard" ton="discret" onPress={reporter} />
          </View>
        </FeuilleModale>
      ) : null}
    </>
  );
}
