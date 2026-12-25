/**
 * La file des messages qui n'ont pas encore atteint le serveur.
 *
 * Logique seule, sans dépendance native : c'est elle qui décide qu'un message
 * repart tout seul, et une erreur ici le ferait partir en désordre ou jamais.
 */

/** `attente` : repartira seul. `echec` : c'est à la personne de décider. */
export type EtatEnvoi = 'en_cours' | 'attente' | 'echec';

interface Envoi {
  etat: EtatEnvoi;
  /** Fois où le serveur a répondu de travers à ce message-là. */
  essais?: number;
  /** Sans intérêt plus tard, comme la trace d'un appel : il ne se garde pas. */
  ephemere?: boolean;
}

interface Expediable {
  auteurId: string;
  envoyeLe: string;
  envoi?: Envoi;
}

/**
 * Au-delà, un message ne part plus de lui-même. « J'arrive » reçu deux jours
 * plus tard ne dit plus ce que son auteur voulait dire.
 */
const AGE_MAX_MS = 24 * 60 * 60 * 1000;

export const tropAncien = (envoyeLe: string, maintenant = Date.now()): boolean =>
  maintenant - Date.parse(envoyeLe) > AGE_MAX_MS;

/**
 * La panne passera d'elle-même : réseau, serveur endormi ou débordé, session à
 * renouveler. Un refus motivé, lui, se répéterait à l'identique.
 */
export function estPassagere(erreur: unknown): boolean {
  const { genre, statut } = (erreur ?? {}) as { genre?: string; statut?: number };
  return (
    genre === 'hors_ligne' ||
    genre === 'reveil_trop_long' ||
    genre === 'non_authentifie' ||
    statut === 429 ||
    (statut !== undefined && statut >= 500)
  );
}

/** Au-delà, ce message-là coince : il laisse passer les suivants. */
const ESSAIS_MAX = 5;

/** Sans réseau, le message n'y est pour rien : seul un serveur joint compte. */
export const compteCommeEssai = (erreur: unknown): boolean => {
  const genre = (erreur as { genre?: string } | undefined)?.genre;
  return genre !== 'hors_ligne' && genre !== 'non_authentifie';
};

/** Le plus ancien d'abord : les messages arrivent dans l'ordre où ils sont écrits. */
export function prochainEnvoi<M extends Expediable>(
  messages: readonly M[],
  moiId: string,
): M | undefined {
  const file = messages.filter(
    (m) => m.auteurId === moiId && !!m.envoi && m.envoi.etat !== 'echec',
  );
  return file.find((m) => (m.envoi?.essais ?? 0) < ESSAIS_MAX) ?? file[0];
}

/** Le réseau a lâché : tout ce qui devait partir attend, dans le même ordre. */
export function mettreEnAttente<M extends Expediable>(messages: M[]): M[] {
  return messages.flatMap((m) => {
    if (m.envoi?.etat !== 'en_cours') return [m];
    if (m.envoi.ephemere) return [];
    return [{ ...m, envoi: { ...m.envoi, etat: 'attente' as const } }];
  });
}

const DELAIS_MS = [3_000, 5_000, 10_000, 20_000];

/** Vite d'abord, puis toutes les trente secondes. */
export const delaiDeReprise = (essai: number): number => DELAIS_MS[essai] ?? 30_000;
