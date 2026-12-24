import { appeler } from '@/lib/api/client';

/** Prénom en clair ; le reste est scellé et s'ouvre dans le store. */
export interface ProfilServeur {
  partenaireId: string;
  prenom: string;
  initiales: string;
  photoVersion?: string;
  anniversaireScelle?: string;
  motScelle?: string;
}

export function lireProfils(
  coupleId: string,
): Promise<{ profils: ProfilServeur[]; couvertureVersion?: string }> {
  return appeler(`/couples/${coupleId}/profils`);
}

/** La photo du couple : la même pour les deux, et chacun peut la changer. */
export function lireCouvertureScellee(
  coupleId: string,
): Promise<{ version: string; photoScellee: string }> {
  return appeler(`/couples/${coupleId}/couverture`);
}

export function poserLaCouverture(
  coupleId: string,
  photoScellee: string,
): Promise<{ version: string }> {
  return appeler(`/couples/${coupleId}/couverture`, {
    methode: 'PUT',
    corps: { photoScellee },
  });
}

export function retirerLaCouverture(coupleId: string): Promise<void> {
  return appeler(`/couples/${coupleId}/couverture`, { methode: 'DELETE' });
}

export function lirePortraitScelle(
  coupleId: string,
  partenaireId: string,
): Promise<{ version: string; photoScellee: string }> {
  return appeler(`/couples/${coupleId}/profils/${partenaireId}/photo`);
}

/** Absent : inchangé. `null` : effacé. */
export function modifierMonProfil(
  coupleId: string,
  corps: {
    prenom?: string;
    anniversaireScelle?: string | null;
    motScelle?: string | null;
  },
): Promise<void> {
  return appeler(`/couples/${coupleId}/profils/moi`, { methode: 'PUT', corps });
}

export function poserMonPortrait(
  coupleId: string,
  photoScellee: string,
): Promise<{ version: string }> {
  return appeler(`/couples/${coupleId}/profils/moi/photo`, {
    methode: 'PUT',
    corps: { photoScellee },
  });
}

export function retirerMonPortrait(coupleId: string): Promise<void> {
  return appeler(`/couples/${coupleId}/profils/moi/photo`, { methode: 'DELETE' });
}
