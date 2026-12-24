import { appeler } from '@/lib/api/client';

/**
 * Ce que chacun gère seul sur son compte. Aucun appel ne nomme quelqu'un : le
 * serveur ne répond que pour la personne du jeton.
 */
export interface SessionOuverte {
  id: string;
  appareil?: string;
  ouverteLe: string;
  activeLe: string;
  /** Vrai pour le téléphone qu'on tient. */
  courante: boolean;
}

export async function lireMonAdresse(): Promise<string> {
  return (await appeler<{ courriel: string }>('/moi/compte')).courriel;
}

/** Rend le nombre d'autres appareils déconnectés. */
export async function changerLeMotDePasse(
  actuel: string,
  nouveau: string,
): Promise<number> {
  const { fermees } = await appeler<{ fermees: number }>('/moi/mot-de-passe', {
    methode: 'POST',
    corps: { actuel, nouveau },
  });
  return fermees;
}

/** Envoie un code à la nouvelle adresse, et la rend telle qu'elle sera gardée. */
export async function demanderLeChangementDAdresse(
  courriel: string,
  motDePasse: string,
): Promise<string> {
  const reponse = await appeler<{ courriel: string }>('/moi/courriel/demandes', {
    methode: 'POST',
    corps: { courriel, motDePasse },
  });
  return reponse.courriel;
}

export async function confirmerLeChangementDAdresse(code: string): Promise<string> {
  const reponse = await appeler<{ courriel: string }>('/moi/courriel', {
    methode: 'POST',
    corps: { code },
  });
  return reponse.courriel;
}

export async function lireMesSessions(): Promise<SessionOuverte[]> {
  return (await appeler<{ sessions: SessionOuverte[] }>('/moi/sessions')).sessions;
}

export async function fermerUneSession(id: string): Promise<void> {
  await appeler<void>(`/moi/sessions/${encodeURIComponent(id)}`, {
    methode: 'DELETE',
  });
}

export async function fermerLesAutresSessions(): Promise<void> {
  await appeler<{ fermees: number }>('/moi/sessions', { methode: 'DELETE' });
}
