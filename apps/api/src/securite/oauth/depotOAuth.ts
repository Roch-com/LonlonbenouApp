/**
 * Persistance du serveur d'autorisation. Même principe que le dépôt métier :
 * un port, deux adaptateurs, aucune logique ici.
 */

import type { DemandeReinitialisation } from '@lonlonbenu/shared';

export interface Compte {
  id: string;
  courriel: string;
  /** Vérificateur scrypt sérialisé. Le mot de passe n'est jamais stocké. */
  verificateur: { sel: string; empreinte: string; n: number; r: number; p: number };
}

export interface CodeAutorisation {
  code: string;
  compteId: string;
  clientId: string;
  /** Défi PKCE, méthode S256 uniquement. */
  defiPkce: string;
  portee: string;
  expireLe: string;
  consommeLe?: string;
}

export interface JetonRafraichissement {
  /** SHA-256 du jeton. Le jeton lui-même n'est jamais stocké. */
  empreinte: string;
  /** Chaîne de rotation : réutiliser un maillon révoque toute la famille. */
  famille: string;
  compteId: string;
  clientId: string;
  portee: string;
  /** Nom lisible du téléphone, tel qu'il s'annonce. Montré à son titulaire seul. */
  appareil?: string;
  emisLe: string;
  expireLe: string;
  utiliseLe?: string;
  revoqueLe?: string;
}

/** Une session ouverte : la dernière maille vivante d'une famille de jetons. */
export interface SessionOuverte {
  famille: string;
  appareil?: string;
  ouverteLe: string;
  /** Dernière rotation. Rien de plus fin : cela coûterait une écriture par requête. */
  activeLe: string;
}

/** Changement d'adresse en attente de son code. */
export interface ChangementCourriel extends DemandeReinitialisation {
  /** La nouvelle adresse, celle qui a reçu le code. */
  courriel: string;
}

export interface DepotOAuth {
  comptes: {
    parCourriel(courriel: string): Promise<Compte | undefined>;
    parId(id: string): Promise<Compte | undefined>;
    enregistrer(compte: Compte): Promise<void>;
    /**
     * Droit à l’effacement (RGPD). Supprime la ligne plutôt que de la marquer
     * close : un compte « désactivé » garde le courriel et le vérificateur de
     * mot de passe, ce qui n’est pas un effacement. Les jetons partent avec :
     * ils portent le nom des téléphones.
     */
    supprimer(id: string): Promise<void>;
  };
  codes: {
    parCode(code: string): Promise<CodeAutorisation | undefined>;
    enregistrer(code: CodeAutorisation): Promise<void>;
  };
  rafraichissements: {
    parEmpreinte(empreinte: string): Promise<JetonRafraichissement | undefined>;
    enregistrer(jeton: JetonRafraichissement): Promise<void>;
    revoquerLaFamille(famille: string, quand: string): Promise<void>;
    /** Sessions encore ouvertes d'un compte, la plus récente d'abord. */
    sessions(compteId: string, maintenant: string): Promise<SessionOuverte[]>;
    /** Vrai si le compte a déjà eu une autre session, même close. */
    dejaServi(compteId: string, saufFamille: string): Promise<boolean>;
  };
  /** Téléphones déjà vus sur un compte. Ne contient que des empreintes. */
  appareilsConnus: {
    connait(compteId: string, empreinte: string): Promise<boolean>;
    /** Le rattache à la session qui l'utilise en ce moment. */
    retenir(compteId: string, empreinte: string, session: string): Promise<void>;
    oublierDeLaSession(compteId: string, session: string): Promise<void>;
    /** Tous, sauf celui de la session gardée. */
    oublierSaufSession(compteId: string, session?: string): Promise<void>;
  };
  reinitialisations: {
    parEmpreinte(empreinte: string): Promise<DemandeReinitialisation | undefined>;
    enregistrer(demande: DemandeReinitialisation): Promise<void>;
    /** Invalide les demandes en cours d'un compte : une seule à la fois. */
    invaliderPour(compteId: string, quand: string): Promise<void>;
  };
  /** Un seul changement en attente par compte : le suivant remplace le précédent. */
  changementsCourriel: {
    pour(compteId: string): Promise<ChangementCourriel | undefined>;
    enregistrer(changement: ChangementCourriel): Promise<void>;
  };
  revocations: {
    revoquer(cle: string, expireLe: string): Promise<void>;
    /** Vrai si l'une des clés est révoquée. Une seule lecture pour toutes. */
    estRevoque(cles: readonly string[]): Promise<boolean>;
  };
}
