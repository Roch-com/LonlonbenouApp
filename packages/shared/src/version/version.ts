/**
 * Pôle ⑥ — l'application est-elle encore à jour ?
 *
 * Ne concerne que les nouveaux binaires. Une mise à jour du seul JavaScript
 * passe par expo-updates et n'a besoin d'aucune annonce.
 */

export type PlateformeApp = 'android' | 'ios';

export interface AnnonceVersion {
  /** Dernière version installable. */
  derniere: string;
  /** En dessous, l'application ne sait plus parler au serveur. */
  minimale?: string;
  liens: Partial<Record<PlateformeApp, string>>;
  nouveautes: string[];
}

export type DecisionMiseAJour =
  | { sorte: 'rien' }
  | {
      sorte: 'proposer' | 'reportee' | 'exiger';
      version: string;
      lien: string;
      nouveautes: string[];
    };

const HEURE_MS = 60 * 60 * 1000;
export const DELAI_ENTRE_RECHERCHES_MS = HEURE_MS;
export const DELAI_REPORT_MS = 3 * 24 * HEURE_MS;
export const NOUVEAUTES_MAX = 3;
export const NOUVEAUTE_LONGUEUR_MAX = 80;

const NUMERO = '(?:0|[1-9]\\d{0,8})';
const FORME = new RegExp(
  `^(${NUMERO})\\.(${NUMERO})\\.(${NUMERO})` +
    '(?:-([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?(?:\\+[0-9A-Za-z.-]+)?$',
);

interface Version {
  numeros: number[];
  preversion: string[];
}

function lire(version: string): Version | undefined {
  const trouve = version.length <= 64 ? FORME.exec(version) : null;
  if (!trouve) return undefined;
  return {
    numeros: [Number(trouve[1]), Number(trouve[2]), Number(trouve[3])],
    preversion: trouve[4]?.split('.') ?? [],
  };
}

export function estVersionValide(version: unknown): version is string {
  return typeof version === 'string' && lire(version) !== undefined;
}

function comparerPreversions(a: string[], b: string[]): number {
  // 1.0.0-beta précède 1.0.0 : l'absence de suffixe l'emporte.
  if (!a.length || !b.length) return b.length - a.length;

  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i];
    const y = b[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xChiffre = /^\d+$/.test(x);
    const yChiffre = /^\d+$/.test(y);
    if (xChiffre && yChiffre) return Number(x) - Number(y);
    if (xChiffre !== yChiffre) return xChiffre ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

/**
 * Négatif si `a` précède `b`, nul à égalité, positif sinon. `undefined` quand
 * l'une des deux est illisible : à l'appelant de se taire plutôt que deviner.
 */
export function comparerVersions(a: string, b: string): number | undefined {
  const gauche = lire(a);
  const droite = lire(b);
  if (!gauche || !droite) return undefined;

  for (let i = 0; i < 3; i += 1) {
    const ecart = gauche.numeros[i]! - droite.numeros[i]!;
    if (ecart !== 0) return ecart;
  }
  return comparerPreversions(gauche.preversion, droite.preversion);
}

// Le nom d'hôte est contrôlé sans `URL`, incomplet dans le moteur du téléphone.
// Pas de `@` : `https://play.google.com@ailleurs.tld` mène ailleurs.
const LIEN_HTTPS =
  /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?(?:[/?#][^\s"'<>\\]*)?$/i;
const LIEN_MAGASIN: Record<PlateformeApp, RegExp> = {
  android: /^market:\/\/details\?[^\s"'<>\\]+$/i,
  ios: /^itms-apps:\/\/[^\s"'<>\\]+$/i,
};

/** Vérifié par le serveur avant l'annonce, puis par le téléphone avant l'ouverture. */
export function estLienDeMiseAJour(
  lien: unknown,
  plateforme: PlateformeApp,
): lien is string {
  return (
    typeof lien === 'string' &&
    lien.length <= 500 &&
    (LIEN_HTTPS.test(lien) || LIEN_MAGASIN[plateforme].test(lien))
  );
}

/** Relit la réponse du serveur. Toute annonce bancale vaut absence d'annonce. */
export function lireAnnonceVersion(brut: unknown): AnnonceVersion | undefined {
  if (typeof brut !== 'object' || brut === null) return undefined;
  const { derniere, minimale, liens, nouveautes } = brut as Record<string, unknown>;

  if (!estVersionValide(derniere)) return undefined;
  if (minimale !== undefined) {
    if (!estVersionValide(minimale)) return undefined;
    // Exiger une version qui n'existe pas enfermerait tout le monde dehors.
    if (comparerVersions(minimale, derniere)! > 0) return undefined;
  }

  const parPlateforme = (
    typeof liens === 'object' && liens !== null ? liens : {}
  ) as Record<string, unknown>;
  const retenus: AnnonceVersion['liens'] = {};
  for (const plateforme of ['android', 'ios'] as const) {
    const lien = parPlateforme[plateforme];
    if (estLienDeMiseAJour(lien, plateforme)) retenus[plateforme] = lien;
  }

  return {
    derniere,
    ...(minimale === undefined ? {} : { minimale }),
    liens: retenus,
    nouveautes: (Array.isArray(nouveautes) ? nouveautes : [])
      .filter((n): n is string => typeof n === 'string' && n.trim() !== '')
      .slice(0, NOUVEAUTES_MAX)
      .map((n) => n.trim().slice(0, NOUVEAUTE_LONGUEUR_MAX)),
  };
}

/** Une horloge reculée ne doit pas bloquer : une date à venir compte comme écoulée. */
export function delaiEcoule(
  depuis: string | undefined,
  maintenant: Date,
  delaiMs: number,
): boolean {
  const ecart = depuis ? maintenant.getTime() - Date.parse(depuis) : NaN;
  return !(ecart >= 0 && ecart < delaiMs);
}

export function deciderMiseAJour(options: {
  installee: string;
  annonce?: AnnonceVersion;
  plateforme: PlateformeApp;
  /** Dernier « Plus tard ». */
  reporteeLe?: string;
  maintenant: Date;
}): DecisionMiseAJour {
  const { installee, annonce, plateforme, reporteeLe, maintenant } = options;
  const lien = annonce?.liens[plateforme];
  // Sans lien, ni proposer ni exiger : la personne n'aurait aucune issue.
  if (!annonce || !lien) return { sorte: 'rien' };

  const ecart = comparerVersions(installee, annonce.derniere);
  if (ecart === undefined || ecart >= 0) return { sorte: 'rien' };

  const suite = { version: annonce.derniere, lien, nouveautes: annonce.nouveautes };
  const sousLeMinimum =
    annonce.minimale !== undefined &&
    (comparerVersions(installee, annonce.minimale) ?? 0) < 0;
  // Le report ne vaut pas ici : il a pu être posé avant que le minimum monte.
  if (sousLeMinimum) return { sorte: 'exiger', ...suite };

  return {
    sorte: delaiEcoule(reporteeLe, maintenant, DELAI_REPORT_MS)
      ? 'proposer'
      : 'reportee',
    ...suite,
  };
}
