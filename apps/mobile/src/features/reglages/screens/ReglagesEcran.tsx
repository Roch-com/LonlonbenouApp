import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Bouton, EnTete } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { useContexteTheme } from '@/design/ThemeProvider';
import { useChat } from '@/features/presence/stores/chatStore';
import { LIBELLES_THEME } from '../components/ChoixTheme';
import { LigneMiseAJour } from '../components/LigneMiseAJour';
import { GroupeReglages, LigneReglage } from '../components/LigneReglage';
import { ResumeProfil } from '../components/ResumeProfil';
import { COURRIEL_SUPPORT, ecrireAuSupport } from '../services/support';
import { chargerMonAdresse, useMonAdresse } from '../stores/adresseStore';
import { estEnPause, usePreferencesDe } from '../stores/notificationsStore';
import { usePush, type EtatPermission } from '../stores/pushStore';
import { useNomEspace, useSessionServeur } from '../stores/sessionServeurStore';
import { useMoi } from '../stores/sessionStore';
import { useVerrouModules } from '../stores/verrouModulesStore';
import { useVerrou } from '../stores/verrouStore';

const PERMISSIONS: Record<EtatPermission, string | undefined> = {
  accordee: 'Autorisées',
  refusee: 'Refusées',
  jamais_demandee: 'À autoriser',
  indisponible: undefined,
};

/**
 * Pôle ⑥ — « Mon compte ».
 *
 * Une liste courte qui dit l'état de chaque chose et mène à sa page. Tout se
 * réglait auparavant sur un seul écran, où il fallait faire défiler vingt puces
 * de notifications pour trouver la déconnexion.
 */
export function ReglagesEcran() {
  const router = useRouter();
  const moi = useMoi();

  const connecte = useSessionServeur((e) => e.etat === 'connecte');
  const coupleId = useSessionServeur((e) => e.coupleId);
  const seDeconnecter = useSessionServeur((e) => e.seDeconnecter);
  const adresse = useMonAdresse();
  const nomEspace = useNomEspace();

  const sauvegarde = useChat((e) => !!e.cles?.secoursLe);
  const verrou = useVerrou((e) => e.actif);
  const proteges = useVerrouModules((e) => e.proteges.length);
  const { preference } = useContexteTheme();
  const enPause = estEnPause(usePreferencesDe(moi.id));
  const permission = usePush((e) => e.permission);
  const relirePermission = usePush((e) => e.relire);

  const [sansCourrier, setSansCourrier] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void relirePermission();
      if (connecte) void chargerMonAdresse();
    }, [connecte, relirePermission]),
  );

  const confirmerLaDeconnexion = () =>
    Alert.alert('Se déconnecter de cet appareil ?', undefined, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se déconnecter', onPress: () => void seDeconnecter() },
    ]);

  return (
    <EcranModale section="Mon compte">
      <EnTete titre="Mon compte" />

      <ResumeProfil />

      <GroupeReglages titre="Compte">
        <LigneReglage
          icone="user"
          libelle="Mon profil"
          onPress={() => router.push('/profil')}
        />
        {connecte ? (
          <>
            <LigneReglage
              icone="mail"
              libelle="Adresse e-mail"
              {...(adresse ? { detail: adresse } : {})}
              onPress={() => router.push('/adresse')}
            />
            <LigneReglage
              icone="key"
              libelle="Mot de passe"
              onPress={() => router.push('/changer-mot-de-passe')}
            />
            <LigneReglage
              icone="smartphone"
              libelle="Appareils connectés"
              onPress={() => router.push('/appareils')}
            />
          </>
        ) : (
          <LigneReglage
            icone="log-in"
            libelle="Se connecter"
            detail="Aucun compte sur cet appareil"
            onPress={() => router.push('/connexion')}
          />
        )}
      </GroupeReglages>

      <GroupeReglages titre="Notre couple">
        {connecte && !coupleId ? (
          <LigneReglage
            icone="link"
            libelle="Relier nos comptes"
            detail="Pas encore reliés"
            onPress={() => router.push('/appairage')}
          />
        ) : null}
        <LigneReglage
          icone="heart"
          libelle="Notre espace"
          detail={nomEspace}
          onPress={() => router.push('/nous')}
        />
        <LigneReglage
          icone="eye"
          libelle="Qui voit quoi"
          onPress={() => router.push('/qui-voit-quoi')}
        />
      </GroupeReglages>

      <GroupeReglages titre="Sécurité">
        {connecte && coupleId ? (
          <LigneReglage
            icone="life-buoy"
            libelle="Sauvegarde des messages"
            valeur={sauvegarde ? 'Activée' : 'À activer'}
            onPress={() => router.push('/sauvegarde')}
          />
        ) : null}
        <LigneReglage
          icone="lock"
          libelle="Verrou de l’application"
          valeur={verrou ? 'Activé' : 'Désactivé'}
          onPress={() => router.push('/verrou')}
        />
        <LigneReglage
          icone="shield"
          libelle="Verrou des modules"
          valeur={verrou && proteges > 0 ? `${proteges} sur 2` : 'Désactivé'}
          onPress={() => router.push('/verrou-modules')}
        />
      </GroupeReglages>

      <GroupeReglages titre="Préférences">
        <LigneReglage
          icone="bell"
          libelle="Notifications"
          {...(enPause
            ? { valeur: 'En pause' }
            : { valeur: PERMISSIONS[permission] })}
          onPress={() => router.push('/notifications')}
        />
        <LigneReglage
          icone="sun"
          libelle="Apparence"
          valeur={LIBELLES_THEME[preference]}
          onPress={() => router.push('/apparence')}
        />
      </GroupeReglages>

      <GroupeReglages titre="Aide">
        <LigneReglage
          icone="help-circle"
          libelle="Questions fréquentes"
          onPress={() => router.push('/questions')}
        />
        {COURRIEL_SUPPORT ? (
          <LigneReglage
            icone="edit-3"
            libelle="Nous écrire"
            {...(sansCourrier ? { detail: COURRIEL_SUPPORT } : {})}
            onPress={() =>
              // Sans application de courriel, l'adresse s'affiche : on peut
              // encore écrire d'ailleurs.
              void ecrireAuSupport().then((ouvert) => setSansCourrier(!ouvert))
            }
          />
        ) : null}
        <LigneMiseAJour />
      </GroupeReglages>

      <GroupeReglages titre="Données">
        {connecte ? (
          <LigneReglage
            icone="download"
            libelle="Exporter mes données"
            onPress={() => router.push('/exporter')}
          />
        ) : null}
        <LigneReglage
          icone="git-branch"
          libelle="Séparer nos comptes"
          onPress={() => router.push('/dissociation')}
        />
        {connecte ? (
          <LigneReglage
            icone="trash-2"
            libelle="Supprimer mon compte"
            grave
            onPress={() => router.push('/supprimer-compte')}
          />
        ) : null}
      </GroupeReglages>

      {connecte ? (
        <Bouton
          libelle="Se déconnecter"
          icone="log-out"
          ton="discret"
          onPress={confirmerLaDeconnexion}
        />
      ) : null}
    </EcranModale>
  );
}
