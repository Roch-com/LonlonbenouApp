/**
 * Pôle ⑥ — Dissociation de compte.
 *
 * Une rupture n'est pas un désabonnement. La règle est simple et vaut dans les
 * deux sens : **plus personne n'accède à rien**. Il n'existe pas d'état où l'un
 * garderait la position, le chat, le cycle ou les confidences de l'autre après
 * la séparation — ce serait exactement l'observation à sens unique que les
 * garde-fous interdisent.
 *
 * L'ordre des opérations compte. **Le serveur d'abord** : c'est lui qui coupe
 * l'accès des deux et prévient l'autre. Sans sa réponse, rien n'est effacé ici :
 * un téléphone vidé seul laisserait l'autre tout lire, sans moyen d'y revenir.
 *
 * Sur le téléphone, la clé du coffre part en premier : à cet instant précis, tout ce qui est chiffré sur l'appareil devient illisible,
 * même si l'effacement qui suit était interrompu (batterie, plantage, retrait
 * de l'app). C'est ce qui rend la révocation immédiate plutôt que
 * « normalement complète ».
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { creerPartage, type ModuleSensible } from '@lonlonbenu/shared';
import { appeler } from '@/lib/api/client';
import { effacerLesBrouillons } from '@/lib/brouillons';
import { oublierLaCle } from '@/lib/chiffrement';
import { useChat } from '@/features/presence/stores/chatStore';
import { oublierTousLesVocaux } from '@/features/presence/services/enregistrementVocal';
import {
  arreterLeSuivi,
  desarmerLeGeofencing,
} from '@/features/presence/services/suiviArrierePlan';
import { useActivite } from '@/features/presence/stores/activiteStore';
import { useJournal } from '@/features/memoire/stores/journalStore';
import { usePosition } from '@/features/presence/stores/positionStore';
import { usePresence } from '@/features/presence/stores/presenceStore';
import { useAxes } from '@/features/croissance/stores/axesStore';
import { useComplicite } from '@/features/croissance/stores/compliciteStore';
import { useParcours } from '@/features/croissance/stores/parcoursStore';
import { useConfidences } from '@/features/croissance/stores/confidencesStore';
import { useViePratique } from '@/features/vie-pratique/stores/viePratiqueStore';
import { useFinances } from '@/features/vie-pratique/stores/financesStore';
import { useLieux } from '@/features/presence/stores/lieuxStore';
import { useSouvenirs } from '@/features/memoire/stores/souvenirsStore';
import { useCycle } from '@/features/intimite/stores/cycleStore';
import { useConnexion } from '@/features/intimite/stores/connexionStore';
import { useSession } from '../stores/sessionStore';
import { useNotifications } from '../stores/notificationsStore';
import { usePush } from '../stores/pushStore';
import { usePartagesServeur } from '../stores/partagesServeurStore';
import { useProfil } from '../stores/profilStore';
import { useSessionServeur } from '../stores/sessionServeurStore';
import { useVerrou } from '../stores/verrouStore';
import { couperSurLeServeur } from '@/lib/coupure';
import { abandonnerLesSuppressions, conclure } from '@/lib/suppression';
import { enregistrerCoupleId } from './secretsSession';
import { effacerVerificateur } from './secretVerrou';
import { useInvitationSauvegarde } from '../stores/invitationSauvegardeStore';
import { effacerLaPaire } from '@/features/presence/services/clesMessages';

/** Modules dont les accès croisés sont révoqués. Sert aussi de texte à l'écran. */
export const ACCES_REVOQUES = [
  'la position et les statuts de présence',
  'la conversation, les notes douces et les humeurs',
  'le cycle et tout ce qui s’y rattache',
  'les confidences, gratitudes et lettres',
  'les axes de croissance et le score d’implication',
  'l’agenda, les projets et le journal des sorties',
  'l’album, ses photos et vos lieux',
  'vos deux profils et leurs photos',
] as const;

const ESPACES_PERSISTES = [
  'lonlonbenu.session',
  'lonlonbenu.presence',
  'lonlonbenu.chat',
  'lonlonbenu.brouillons',
  'lonlonbenu.axes',
  'lonlonbenu.confidences',
  'lonlonbenu.verrou',
  'lonlonbenu.notifications',
  'lonlonbenu.vie-pratique',
  'lonlonbenu.cycle',
  'lonlonbenu.push',
  'lonlonbenu.souvenirs',
  'lonlonbenu.finances',
  'lonlonbenu.lieux',
  'lonlonbenu.profil',
  'lonlonbenu.sauvegarde',
] as const;

/**
 * Coupe tous les accès croisés, des deux côtés, puis vide ce téléphone.
 * Irréversible : il n'y a pas de sauvegarde, c'est le principe.
 *
 * Lève si le serveur n'a pas confirmé. Rien n'a alors été touché.
 */
export async function dissocierLeCouple(): Promise<void> {
  await conclure();
  if (!sansCompte()) await couperSurLeServeur(appeler);
  await viderCeTelephone();
}

/** Un espace resté sur ce téléphone, sans compte : il n'y a personne à couper. */
function sansCompte(): boolean {
  const { etat, partenaireId } = useSessionServeur.getState();
  return etat === 'anonyme' && !partenaireId && !useProfil.getState().coupleId;
}

/**
 * Vide ce téléphone de tout ce qui venait du couple.
 *
 * `garderLeVerrou` : la séparation a été décidée depuis l'autre téléphone.
 * Elle n'a pas à retirer le code qui protège celui-ci.
 */
export async function viderCeTelephone({
  garderLeVerrou = false,
} = {}): Promise<void> {
  abandonnerLesSuppressions();

  // 0. Plus aucune position ne part, même l'application fermée.
  await arreterLeSuivi().catch(() => undefined);
  await desarmerLeGeofencing().catch(() => undefined);

  // 1. La clé d'abord : à partir d'ici, plus rien n'est déchiffrable.
  await oublierLaCle();

  // 2. Le code de verrouillage, qui n'a plus d'objet.
  if (!garderLeVerrou) await effacerVerificateur();

  // La paire de cles de messages : sans elle, aucune enveloppe residuelle
  // ne pourra jamais etre ouverte, meme si une copie en subsistait.
  await effacerLaPaire();
  await enregistrerCoupleId(undefined);

  // L'inscription push locale. Côté serveur, l'endpoint de dissociation délie
  // les appareils des deux partenaires — mais garder ici la trace d'un jeton
  // inscrit ferait croire à une inscription qui n'existe plus.
  await usePush.getState().oublier();

  // 3. Les enveloppes elles-mêmes, pour ne pas laisser de résidus illisibles.
  await AsyncStorage.multiRemove([...ESPACES_PERSISTES]);

  // 4. La mémoire vive, sinon l'écran continuerait d'afficher ce qui vient
  //    d'être révoqué jusqu'au prochain lancement.
  useChat.persist.clearStorage();
  usePresence.persist.clearStorage();
  useAxes.persist.clearStorage();
  useConfidences.persist.clearStorage();
  useSession.persist.clearStorage();
  useVerrou.persist.clearStorage();
  useNotifications.persist.clearStorage();
  useViePratique.persist.clearStorage();
  useCycle.persist.clearStorage();
  usePush.persist.clearStorage();
  useSouvenirs.persist.clearStorage();
  useFinances.persist.clearStorage();
  useLieux.persist.clearStorage();
  useProfil.persist.clearStorage();

  useChat.getState().vider();
  effacerLesBrouillons();
  // Les enveloppes audio partent avec le reste, mais les clairs déchiffrés
  // vivent dans le cache de l'appareil : ils survivraient à la séparation.
  void oublierTousLesVocaux();
  usePresence.getState().vider();
  useAxes.getState().vider();
  useConfidences.getState().vider();
  useViePratique.getState().vider();
  useCycle.getState().vider();
  useSouvenirs.getState().vider();
  useFinances.getState().vider();
  useLieux.getState().vider();
  useProfil.getState().vider();
  useProfil.setState({ coupleId: undefined });
  usePosition.getState().vider();
  useActivite.getState().vider();
  usePartagesServeur.getState().vider();
  useJournal.getState().vider();
  useComplicite.getState().vider();
  useParcours.getState().vider();
  useConnexion.getState().vider();
  useVerrou.setState(
    garderLeVerrou
      ? // Réécrit avec la nouvelle clé du téléphone.
        {}
      : {
          actif: false,
          deverrouille: true,
          echecs: 0,
          dernierEchecLe: undefined,
          masqueDepuis: undefined,
        },
  );
  useSessionServeur.setState({
    coupleId: undefined,
    depuis: undefined,
    nomEspace: undefined,
    partenaires: undefined,
  });

  useInvitationSauvegarde.setState({ plusTard: false });

  // 5. Le journal de notifications, qui contient l'historique des partages.
  useNotifications.setState({ journal: [], preferences: {} });

  // 6. Tous les consentements retombent à zéro, des deux côtés à la fois.
  //    Aucun partage ne survit. Le cycle, lui, appartient au serveur : c'est
  //    l'endpoint de dissociation qui l'efface.
  const { couple, partages } = useSession.getState();
  const [unPartenaire, lAutre] = couple.partenaires;
  useSession.setState({
    partages: Object.fromEntries(
      Object.keys(partages).map((module) => [
        module,
        creerPartage(module as ModuleSensible, unPartenaire.id, lAutre.id, false),
      ]),
    ),
  });
}

/**
 * Renvoie l'app à son point de départ. Séparé de l'effacement à dessein :
 * si l'onboarding réapparaissait immédiatement, l'écran de confirmation
 * disparaîtrait sous les yeux de la personne. On attend qu'elle ferme.
 */
export function repartirDeZero(): void {
  useSession.setState({ onboardingFait: false, nomEspace: 'Notre espace' });
}
