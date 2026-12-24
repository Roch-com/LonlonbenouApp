/** Arithmétique de jours civils, en UTC, partagée par le compteur et le score. */

export const MS_PAR_JOUR = 86_400_000;

/** Minuit UTC du jour civil d'une date ISO (YYYY-MM-DD ou datetime complet). */
export function jourUtc(iso: string): number {
  const [annee, mois, jour] = iso.slice(0, 10).split('-').map(Number);
  if (!annee || !mois || !jour) throw new Error(`Date invalide : ${iso}`);
  return Date.UTC(annee, mois - 1, jour);
}

/**
 * `YYYY-MM-DD` d'un jour qui existe. La forme seule laissait passer un
 * 31 février, que PostgreSQL refuse ensuite sans rien expliquer.
 */
export function estJourCivil(valeur: unknown): valeur is string {
  if (typeof valeur !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return false;
  const instant = new Date(`${valeur}T00:00:00.000Z`);
  return (
    !Number.isNaN(instant.getTime()) && instant.toISOString().slice(0, 10) === valeur
  );
}

/** Nombre de jours civils entre deux dates. Même jour = 0. */
export function joursEntre(depuis: string, jusqua: string): number {
  return Math.floor((jourUtc(jusqua) - jourUtc(depuis)) / MS_PAR_JOUR);
}

/**
 * Le même quantième `mois` mois plus tard, ramené à la fin du mois s'il
 * n'existe pas : le 31 janvier plus un mois tombe le 28 ou le 29 février.
 *
 * Toujours compter depuis la date d'origine, jamais de proche en proche : un
 * 31 passé par février resterait au 28 pour toujours.
 */
export function ajouterMois(depuis: string, mois: number): string {
  const [annee, moisDepart, quantieme] = depuis.slice(0, 10).split('-').map(Number);
  if (!annee || !moisDepart || !quantieme) {
    throw new Error(`Date invalide : ${depuis}`);
  }
  const total = annee * 12 + (moisDepart - 1) + mois;
  const dernier = new Date(
    Date.UTC(Math.floor(total / 12), (total % 12) + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(Math.floor(total / 12), total % 12, Math.min(quantieme, dernier)),
  )
    .toISOString()
    .slice(0, 10);
}

/** Date ISO courte obtenue en décalant `depuis` de `jours`. */
export function ajouterJours(depuis: string, jours: number): string {
  return new Date(jourUtc(depuis) + jours * MS_PAR_JOUR).toISOString().slice(0, 10);
}
