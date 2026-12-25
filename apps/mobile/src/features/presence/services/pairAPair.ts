/**
 * La liaison pair-à-pair d'un appel.
 *
 * ## Ce qui passe où
 *
 * Le son et l'image vont **directement** d'un téléphone à l'autre, chiffrés
 * par WebRTC. Quand l'opérateur l'interdit — souvent, entre deux données
 * mobiles —, ils passent par un relais qui transporte le même flux chiffré,
 * sans pouvoir l'ouvrir. La négociation transite par notre serveur, scellée.
 *
 * WebRTC choisit seul : le relais ne sert que si la liaison directe échoue.
 * `lib/relais.ts` dit d'où viennent les serveurs.
 */
import { PermissionsAndroid, Platform } from 'react-native';
import { setAudioModeAsync } from 'expo-audio';
import {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  mediaDevices,
  type MediaStream,
} from 'react-native-webrtc';
import type { ServeurIce } from '@/lib/relais';

/** Levée quand le micro ou la caméra a été refusé. */
export class PermissionRefusee extends Error {
  constructor(readonly video: boolean) {
    super(
      video
        ? 'Sans accès au micro et à la caméra, l’appel vidéo ne peut pas démarrer. Vous pouvez les autoriser dans les réglages du téléphone.'
        : 'Sans accès au micro, l’appel ne peut pas démarrer. Vous pouvez l’autoriser dans les réglages du téléphone.',
    );
    this.name = 'PermissionRefusee';
  }
}

/**
 * Demande micro et caméra avant d'ouvrir le matériel.
 *
 * Les déclarer au manifeste ne suffit pas sur Android : sans demande à
 * l'exécution, `getUserMedia` échoue. C'est ce qui empêchait tout appel
 * d'aboutir — l'erreur remontait, l'appel se nettoyait, et rien à l'écran ne
 * disait pourquoi.
 *
 * Sur iOS, le système demande de lui-même au premier accès : il n'y a rien à
 * faire ici.
 */
async function demanderLeMateriel(video: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;

  const voulues = [
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    ...(video ? [PermissionsAndroid.PERMISSIONS.CAMERA] : []),
  ];
  const reponses = await PermissionsAndroid.requestMultiple(voulues);

  const toutAccorde = voulues.every(
    (p) => reponses[p] === PermissionsAndroid.RESULTS.GRANTED,
  );
  if (!toutAccorde) throw new PermissionRefusee(video);
}

export interface Liaison {
  /** Ce que la caméra et le micro produisent ici. */
  fluxLocal: MediaStream;
  /** Ce qui arrive d'en face. Absent tant que rien n'est reçu. */
  fluxDistant?: MediaStream;
  connexion: RTCPeerConnection;
  /** Coupe tout : pistes, connexion, matériel. */
  raccrocher: () => void;
  couperLeMicro: (coupe: boolean) => void;
  couperLaCamera: (coupe: boolean) => void;
  /** Bascule entre caméra avant et arrière. */
  retournerLaCamera: () => void;
  /**
   * Allume la caméra en cours d'appel et rend le flux local mis à jour.
   *
   * Rend `undefined` si une piste vidéo est déjà là, ou si la caméra est
   * refusée. L'appelant doit renégocier après : ajouter une piste ne la fait
   * pas traverser toute seule.
   */
  allumerLaCamera: () => Promise<MediaStream | undefined>;
}

/**
 * Route le son vers le haut-parleur, ou vers l'écouteur.
 *
 * `shouldRouteThroughEarpiece` est l'inverse de ce qu'on manipule : à `true`,
 * le son sort de l'écouteur, contre l'oreille. Un appel audio démarre donc
 * ainsi, et un appel vidéo au haut-parleur — on ne tient pas un appel vidéo
 * contre son oreille.
 */
export async function router(hautParleur: boolean): Promise<void> {
  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
    shouldRouteThroughEarpiece: !hautParleur,
  }).catch(() => undefined);
}

interface Options {
  video: boolean;
  /** Attendus après l'autorisation, avant d'ouvrir le matériel. */
  serveurs: Promise<ServeurIce[]>;
  /** Appelé pour chaque chemin réseau découvert : à sceller et à envoyer. */
  onCandidat: (candidat: unknown) => void;
  onFluxDistant: (flux: MediaStream) => void;
  /** Appelé quand la liaison échoue ou se rompt. */
  onEchec: () => void;
}

/**
 * Prépare le matériel et la connexion.
 *
 * Le micro et la caméra sont ouverts **avant** toute négociation : sans
 * pistes, l'offre décrirait une session vide et l'autre n'entendrait rien.
 */
export async function ouvrirLiaison({
  video,
  serveurs,
  onCandidat,
  onFluxDistant,
  onEchec,
}: Options): Promise<Liaison> {
  await demanderLeMateriel(video);
  // Avant d'ouvrir le micro : raccrocher pendant l'attente le laisserait allumé.
  const iceServers = await serveurs;

  const fluxLocal = (await mediaDevices.getUserMedia({
    audio: true,
    video: video ? { facingMode: 'user' } : false,
  })) as MediaStream;

  const connexion = new RTCPeerConnection({ iceServers });

  for (const piste of fluxLocal.getTracks()) {
    connexion.addTrack(piste, fluxLocal);
  }

  connexion.onicecandidate = (evenement: { candidate: unknown }) => {
    if (evenement.candidate) onCandidat(evenement.candidate);
  };

  connexion.ontrack = (evenement: { streams: MediaStream[] }) => {
    const flux = evenement.streams[0];
    if (!flux) return;
    // Prévenir à **chaque** piste, pas seulement à la première : quand l'autre
    // allume sa caméra en cours d'appel, la vidéo rejoint le flux déjà connu.
    // Ne signaler que les flux nouveaux laissait l'écran en mode audio alors
    // que l'image arrivait.
    onFluxDistant(flux);
  };

  connexion.onconnectionstatechange = () => {
    const etat = (connexion as unknown as { connectionState: string })
      .connectionState;
    // `failed` est définitif ; `disconnected` peut se réparer tout seul, on ne
    // raccroche donc pas dessus.
    if (etat === 'failed' || etat === 'closed') onEchec();
  };

  const trouverPiste = (sorte: 'audio' | 'video') =>
    fluxLocal.getTracks().find((p) => p.kind === sorte);

  return {
    fluxLocal,
    connexion,

    raccrocher() {
      for (const piste of fluxLocal.getTracks()) piste.stop();
      // Sans `close`, la connexion garde le micro ouvert : le voyant reste
      // allumé après l'appel, ce qui inquiète à juste titre.
      connexion.close();
    },

    couperLeMicro(coupe) {
      const piste = trouverPiste('audio');
      if (piste) piste.enabled = !coupe;
    },

    couperLaCamera(coupe) {
      const piste = trouverPiste('video');
      if (piste) piste.enabled = !coupe;
    },

    retournerLaCamera() {
      const piste = trouverPiste('video') as unknown as {
        _switchCamera?: () => void;
      };
      piste?._switchCamera?.();
    },

    async allumerLaCamera() {
      if (trouverPiste('video')) return undefined;

      let camera: MediaStream;
      try {
        camera = (await mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
        })) as MediaStream;
      } catch {
        return undefined;
      }

      for (const piste of camera.getVideoTracks()) {
        // La piste rejoint le flux local *et* la connexion : le premier sert à
        // l'aperçu, la seconde à ce que l'autre reçoit.
        fluxLocal.addTrack(piste);
        connexion.addTrack(piste, fluxLocal);
      }
      return fluxLocal;
    },
  };
}

/** L'offre de l'appelant. */
export async function creerOffre(connexion: RTCPeerConnection): Promise<unknown> {
  const offre = await connexion.createOffer({});
  await connexion.setLocalDescription(offre);
  return offre;
}

/** La réponse de celui qui décroche. */
export async function creerReponse(
  connexion: RTCPeerConnection,
  offre: unknown,
): Promise<unknown> {
  await connexion.setRemoteDescription(new RTCSessionDescription(offre as never));
  const reponse = await connexion.createAnswer();
  await connexion.setLocalDescription(reponse);
  return reponse;
}

/** Tant qu'elle manque, WebRTC refuse les chemins réseau de l'autre. */
export const connaitLAutre = (connexion: RTCPeerConnection): boolean =>
  !!connexion.remoteDescription;

/** L'appelant reçoit la réponse. */
export async function accepterReponse(
  connexion: RTCPeerConnection,
  reponse: unknown,
): Promise<void> {
  await connexion.setRemoteDescription(new RTCSessionDescription(reponse as never));
}

/**
 * Ajoute un chemin réseau reçu.
 *
 * À n'appeler qu'une fois l'autre connu (`connaitLAutre`) : WebRTC refuse ceux
 * qui arrivent avant, et perdre celui du relais peut faire échouer l'appel.
 */
export async function ajouterCandidat(
  connexion: RTCPeerConnection,
  candidat: unknown,
): Promise<void> {
  try {
    await connexion.addIceCandidate(new RTCIceCandidate(candidat as never));
  } catch {
    // Sans conséquence : d'autres chemins suivront.
  }
}
