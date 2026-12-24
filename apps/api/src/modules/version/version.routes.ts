/**
 * Pôle ⑥ — annonce d'une nouvelle version de l'application.
 *
 * Publique, et sans jamais toucher la base : chaque téléphone l'appelle à son
 * ouverture, y compris avant connexion.
 */
import type { FastifyInstance } from 'fastify';
import {
  comparerVersions,
  estLienDeMiseAJour,
  estVersionValide,
  lireAnnonceVersion,
  type AnnonceVersion,
} from '@lonlonbenu/shared';

export interface LectureAnnonce {
  annonce?: AnnonceVersion;
  /** Variables à corriger. Leur nom seul, pour le journal. */
  invalides: string[];
}

/**
 * Une seule valeur fausse et rien n'est annoncé : une annonce à moitié juste
 * peut envoyer tout le monde vers un lien mort, ou exiger l'impossible.
 */
export function lireAnnonceDepuisEnv(
  env: Record<string, string | undefined> = process.env,
): LectureAnnonce {
  const lire = (nom: string) => env[nom]?.trim() || undefined;
  const derniere = lire('LONLONBENU_VERSION_DERNIERE');
  const minimale = lire('LONLONBENU_VERSION_MINIMALE');
  const android = lire('LONLONBENU_LIEN_ANDROID');
  const ios = lire('LONLONBENU_LIEN_IOS');
  const nouveautes = lire('LONLONBENU_NOUVEAUTES');

  // Sans dernière version, le reste ne dit rien : c'est l'interrupteur.
  if (!derniere) return { invalides: [] };

  const invalides: string[] = [];
  if (!estVersionValide(derniere)) invalides.push('LONLONBENU_VERSION_DERNIERE');
  if (
    minimale &&
    (!estVersionValide(minimale) || (comparerVersions(minimale, derniere) ?? 0) > 0)
  ) {
    invalides.push('LONLONBENU_VERSION_MINIMALE');
  }
  if (android && !estLienDeMiseAJour(android, 'android')) {
    invalides.push('LONLONBENU_LIEN_ANDROID');
  }
  if (ios && !estLienDeMiseAJour(ios, 'ios')) invalides.push('LONLONBENU_LIEN_IOS');
  if (!android && !ios) {
    invalides.push('LONLONBENU_LIEN_ANDROID', 'LONLONBENU_LIEN_IOS');
  }
  if (invalides.length > 0) return { invalides };

  const annonce = lireAnnonceVersion({
    derniere,
    minimale,
    liens: { android, ios },
    nouveautes: nouveautes?.split('|'),
  });
  return { ...(annonce ? { annonce } : {}), invalides };
}

export function enregistrerRoutesVersion(
  app: FastifyInstance,
  annonce: AnnonceVersion | undefined,
): void {
  app.get('/version', async (_requete, reponse) => {
    // Cinq minutes : assez pour amortir, assez court pour qu'un minimum posé
    // par erreur se corrige vite.
    void reponse.header('cache-control', 'public, max-age=300');
    return { annonce: annonce ?? null };
  });
}
