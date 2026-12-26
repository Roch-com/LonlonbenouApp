/**
 * Le module natif des vidéos (`apps/mobile/modules/videos`).
 *
 * Réduire et sceller plusieurs mégaoctets en JavaScript figerait le téléphone :
 * les deux se font en natif. Android seulement pour l'instant ; ailleurs, le
 * module est absent et les vidéos ne sont pas proposées.
 */
import { requireOptionalNativeModule, type NativeModule } from 'expo';
import {
  DUREE_MAX_VIDEO_S,
  encoderBase64,
  precedentesDe,
} from '@lonlonbenu/shared';
import { ErreurApi } from '@/lib/api/erreurs';

declare class ModuleVideos extends NativeModule<{
  progres: (e: { pourcent: number }) => void;
}> {
  apercu(source: string): Promise<string>;
  preparer(
    source: string,
    destination: string,
    cle: string,
    coteMax: number,
    debit: number,
    dureeMaxMs: number,
  ): Promise<number>;
  ouvrir(source: string, destination: string, cles: string[]): Promise<void>;
}

const natif = requireOptionalNativeModule<ModuleVideos>('LonlonbenuVideos');

export const videosPossibles = !!natif;

/** 720p à 2 Mbit/s : une minute pèse environ quinze mégaoctets. */
const COTE = 720;
const DEBIT = 2_000_000;

const exiger = () => {
  if (!natif) throw new Error('Module vidéo absent');
  return natif;
};

/** Une image de la vidéo, en clair, dans le cache. */
export const apercuDeVideo = (uri: string) => exiger().apercu(uri);

/** Réduit et scelle. Rend la durée gardée, en secondes. */
export async function preparerLaVideo(
  cle: Uint8Array,
  uri: string,
  destination: string,
  surProgres: (pourcent: number) => void,
): Promise<number> {
  const module = exiger();
  const ecoute = module.addListener('progres', (e) => surProgres(e.pourcent));
  try {
    const dureeMs = await module.preparer(
      uri,
      destination,
      encoderBase64(cle),
      COTE,
      DEBIT,
      DUREE_MAX_VIDEO_S * 1000,
    );
    return Math.min(DUREE_MAX_VIDEO_S, Math.max(1, Math.round(dureeMs / 1000)));
  } catch (cause) {
    console.warn('[videos] préparation refusée', (cause as Error).message);
    throw new ErreurApi(
      'conflit',
      'Cette vidéo n’a pas pu être préparée. Essayez avec une autre.',
      400,
    );
  } finally {
    ecoute.remove();
  }
}

export const ouvrirLaVideo = (
  cle: Uint8Array,
  source: string,
  destination: string,
): Promise<void> =>
  exiger().ouvrir(
    source,
    destination,
    [cle, ...precedentesDe(cle)].map(encoderBase64),
  );
