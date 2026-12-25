/**
 * Pôle ⑥ — les appareils connectés à un compte.
 *
 * **Chacun ne voit que les siens.** Rien ici ne prend d'identifiant de couple :
 * dire à quelqu'un sur quels téléphones l'autre est connecté, ou quand, serait
 * exactement l'observation que le projet s'interdit. Fermer une session ne
 * prévient pas non plus le partenaire, ce n'est pas son affaire.
 *
 * Fermer une session coupe ses trois accès à la fois : les jetons, les
 * notifications poussées, le canal temps réel. En oublier un laisserait un
 * téléphone perdu continuer de sonner.
 */
import type { PartenaireId } from '@lonlonbenu/shared';
import type { Depot } from '../../domaine/depot.ts';
import type { DepotOAuth } from '../../securite/oauth/depotOAuth.ts';
import type { ServeurAutorisation } from '../../securite/oauth/serveurAutorisation.ts';
import type { CanalTempsReel } from '../../temps-reel/canal.ts';

const LONGUEUR_MAX_APPAREIL = 60;

/** Nom annoncé par le téléphone : borné, et sans caractère invisible. */
export function nettoyerNomAppareil(brut: unknown): string | undefined {
  if (typeof brut !== 'string') return undefined;
  const nom = brut
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...nom].slice(0, LONGUEUR_MAX_APPAREIL).join('') || undefined;
}

export interface SessionVisible {
  id: string;
  /** Absent tant que ce téléphone n'a pas renouvelé son jeton. */
  appareil?: string;
  ouverteLe: string;
  activeLe: string;
  courante: boolean;
}

export interface ServiceSessions {
  lister(compteId: PartenaireId, courante?: string): Promise<SessionVisible[]>;
  /** Faux si elle n'existe pas ou n'est pas à cette personne. */
  fermer(compteId: PartenaireId, session: string): Promise<boolean>;
  /** Ferme tout, sauf `sauf`. Rend le nombre de sessions fermées. */
  fermerLesAutres(compteId: PartenaireId, sauf?: string): Promise<number>;
}

export function creerServiceSessions(
  depot: Depot,
  depotOAuth: DepotOAuth,
  autorisation: ServeurAutorisation,
  canal: CanalTempsReel,
): ServiceSessions {
  const ouvertes = (compteId: string) =>
    depotOAuth.rafraichissements.sessions(compteId, new Date().toISOString());

  return {
    async lister(compteId, courante) {
      return (await ouvertes(compteId)).map(({ famille, ...reste }) => ({
        id: famille,
        ...reste,
        courante: famille === courante,
      }));
    },

    async fermer(compteId, session) {
      // Cherchée parmi les siennes : l'identifiant d'une session d'autrui se
      // comporte exactement comme un identifiant inventé.
      if (!(await ouvertes(compteId)).some((s) => s.famille === session)) {
        return false;
      }
      await autorisation.fermerLaSession(session);
      await depot.appareils.effacerDeLaSession(compteId, session);
      // Écarté à la main : s'il revient, il s'annoncera comme un inconnu.
      await depotOAuth.appareilsConnus.oublierDeLaSession(compteId, session);
      canal.couper(compteId);
      return true;
    },

    async fermerLesAutres(compteId, sauf) {
      const autres = (await ouvertes(compteId)).filter((s) => s.famille !== sauf);
      for (const { famille } of autres) await autorisation.fermerLaSession(famille);
      await depot.appareils.effacerSaufSession(compteId, sauf);
      await depotOAuth.appareilsConnus.oublierSaufSession(compteId, sauf);
      canal.couper(compteId);
      return autres.length;
    },
  };
}
