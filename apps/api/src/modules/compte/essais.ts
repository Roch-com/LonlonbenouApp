import { ESSAIS_MAX_REINITIALISATION } from '@lonlonbenu/shared';

const BLOCAGE_MS = 15 * 60_000;

/**
 * Freine la recherche du mot de passe depuis une session ouverte.
 *
 * Même plafond que les codes à usage unique. Compté en mémoire : c'est par
 * compte et non par adresse, et l'écrire en base réveillerait celle-ci à chaque
 * faute de frappe. Un redémarrage rend cinq essais, ce qui ne change rien.
 */
export function creerFreinEssais(maintenant: () => number = Date.now) {
  const echecs = new Map<string, { nombre: number; dernier: number }>();

  const lire = (compteId: string) => {
    const trouve = echecs.get(compteId);
    if (trouve && maintenant() - trouve.dernier >= BLOCAGE_MS) {
      echecs.delete(compteId);
      return undefined;
    }
    return trouve;
  };

  return {
    bloque: (compteId: string) =>
      (lire(compteId)?.nombre ?? 0) >= ESSAIS_MAX_REINITIALISATION,
    noterUnEchec(compteId: string) {
      const nombre = (lire(compteId)?.nombre ?? 0) + 1;
      echecs.set(compteId, { nombre, dernier: maintenant() });
    },
    oublier: (compteId: string) => void echecs.delete(compteId),
  };
}
