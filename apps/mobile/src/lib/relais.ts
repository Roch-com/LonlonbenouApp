/**
 * Par où passe un appel : les serveurs que le téléphone consulte.
 *
 * STUN dit à chacun son adresse publique. Le relais (TURN), ouvert par notre
 * serveur pour quelques heures, fait passer le flux chiffré quand la liaison
 * directe est impossible — le cas courant entre deux données mobiles.
 */

export interface ServeurIce {
  urls: string | string[];
  username?: string;
  credential?: string;
}

interface Acces {
  serveurs: ServeurIce[];
  expireLe?: string;
}

/** Sans relais, les STUN publics : ils ne voient passer aucun flux. */
export const SERVEURS_DIRECTS: ServeurIce[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/** Ça sonne déjà : au-delà, on part sans relais plutôt que d'attendre. */
const PATIENCE_MS = 4_000;
/** Un accès doit tenir jusqu'au bout d'un très long appel. */
const MARGE_MS = 3 * 60 * 60 * 1000;

export function creerRelais(
  demander: (coupleId: string) => Promise<Acces>,
  maintenant: () => number = Date.now,
) {
  let garde: { pour: string; expire: number; serveurs: ServeurIce[] } | undefined;
  let enVol: { pour: string; promesse: Promise<ServeurIce[]> } | undefined;

  const chercher = (pour: string): Promise<ServeurIce[]> => {
    if (garde?.pour === pour && garde.expire - maintenant() > MARGE_MS) {
      return Promise.resolve(garde.serveurs);
    }
    if (enVol?.pour === pour) return enVol.promesse;
    const promesse = demander(pour)
      .then(({ serveurs, expireLe }) => {
        if (serveurs.length === 0 || !expireLe) return SERVEURS_DIRECTS;
        garde = { pour, expire: Date.parse(expireLe), serveurs };
        return serveurs;
      })
      .catch(() => SERVEURS_DIRECTS)
      .finally(() => {
        enVol = undefined;
      });
    enVol = { pour, promesse };
    return promesse;
  };

  return {
    /** Les demande d'avance, dès que ça sonne : décrocher n'attendra pas. */
    preparer: (coupleId: string): void => void chercher(coupleId),

    /** Ne lève jamais, et ne fait jamais attendre plus de quatre secondes. */
    async serveurs(coupleId: string): Promise<ServeurIce[]> {
      let minuterie: ReturnType<typeof setTimeout> | undefined;
      const patience = new Promise<ServeurIce[]>((rendre) => {
        minuterie = setTimeout(() => rendre(SERVEURS_DIRECTS), PATIENCE_MS);
      });
      try {
        return await Promise.race([chercher(coupleId), patience]);
      } finally {
        clearTimeout(minuterie);
      }
    },

    /** Déconnexion, séparation : cet accès n'a plus lieu d'être. */
    oublier: (): void => {
      garde = undefined;
      enVol = undefined;
    },
  };
}
