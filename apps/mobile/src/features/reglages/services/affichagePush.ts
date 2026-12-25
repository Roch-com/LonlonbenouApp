/**
 * Ce que l'application fait d'une notification : l'afficher, la ranger, et
 * ouvrir le bon écran quand on la touche.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { CanalPush } from '@lonlonbenu/shared';
import { useAppels } from '@/features/presence/stores/appelStore';

let configure = false;

/** Écran affiché en ce moment, tenu par `useOuvertureNotifications`. */
let cheminCourant = '/';

export function noterLeChemin(chemin: string): void {
  cheminCourant = chemin;
}

/**
 * Rubrique d'une notification. Android la rend à deux endroits selon que
 * l'application était ouverte ou non au moment de la réception.
 */
export function rubriqueDe(notification: Notifications.Notification): unknown {
  const { content, trigger } = notification.request;
  const distante = (
    trigger as { remoteMessage?: { data?: Record<string, unknown> } } | null
  )?.remoteMessage?.data;
  return content.data?.['categorie'] ?? distante?.['categorie'];
}

const estUnSos = (n: Notifications.Notification): boolean =>
  rubriqueDe(n) === 'sos' || n.request.content.title === 'SOS';

/** Ce qui ne s'efface pas du volet parce qu'on a ouvert autre chose. */
const aGarder = (n: Notifications.Notification): boolean =>
  estUnSos(n) || rubriqueDe(n) === 'connexion';

export function configurerAffichagePush(): void {
  if (configure) return;
  configure = true;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const sos = estUnSos(notification);
      // L'écran d'appel est là, et il sonne mieux qu'un bandeau. S'il n'y est
      // pas — canal coupé, verrou — le bandeau est tout ce qui préviendra.
      const appel =
        rubriqueDe(notification) === 'appel' && !!useAppels.getState().appel;
      // Un bandeau « un message vous attend » par-dessus la conversation où il
      // vient d'apparaître n'annonce rien, il gêne.
      const dejaSousLesYeux =
        cheminCourant === '/chat' && rubriqueDe(notification) === 'message';
      return {
        shouldShowBanner: sos || !(appel || dejaSousLesYeux),
        // L'app est ouverte : seuls un SOS et une connexion inconnue méritent de
        // rester dans le volet. Le reste s'y accumulait sans que rien ne vienne
        // l'en retirer.
        shouldShowList: aGarder(notification),
        shouldPlaySound: sos || (!appel && rubriqueDe(notification) === 'appel'),
        shouldSetBadge: false,
      };
    },
  });
}

const CANAUX: Record<
  CanalPush,
  { nom: string; fort: boolean; vibration?: number[] }
> = {
  sos: { nom: 'SOS', fort: true },
  // Une seule notification pour toute une sonnerie : elle vibre longuement.
  appels: { nom: 'Appels', fort: true, vibration: [0, 900, 500, 900, 500, 900] },
  messages: { nom: 'Messages et confidences', fort: true },
  douces: { nom: 'Rappels et nouvelles', fort: false },
};

/**
 * Déclare les canaux Android. Sans eux, tout tombe dans un canal par défaut,
 * sans bandeau : le message arrive dans le volet et personne ne le voit.
 * À faire avant de demander la permission — Android 13 l'exige.
 */
export async function preparerLesCanaux(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Promise.all(
    (Object.keys(CANAUX) as CanalPush[]).map((id) =>
      Notifications.setNotificationChannelAsync(id, {
        name: CANAUX[id].nom,
        importance: CANAUX[id].fort
          ? Notifications.AndroidImportance.HIGH
          : Notifications.AndroidImportance.DEFAULT,
        ...(CANAUX[id].vibration
          ? { enableVibrate: true, vibrationPattern: CANAUX[id].vibration }
          : {}),
      }),
    ),
  );
}

/**
 * Vide le volet de ce qui est arrivé pendant l'absence.
 *
 * Ces notifications ne disent qu'une chose : « ouvrez l'app ». C'est fait. Un
 * SOS et une connexion inconnue y restent : personne ne les a encore lus.
 */
export async function rangerLesNotifications(): Promise<void> {
  try {
    const affichees = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      affichees
        .filter((n) => !aGarder(n))
        .map((n) => Notifications.dismissNotificationAsync(n.request.identifier)),
    );
    await Notifications.setBadgeCountAsync(0);
  } catch {
    // Le volet appartient au système : s'il refuse, rien d'autre n'en dépend.
  }
}
