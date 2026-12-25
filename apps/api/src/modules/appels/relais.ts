/**
 * Le relais des appels (TURN), chez Cloudflare.
 *
 * En données mobiles, l'opérateur interdit souvent à deux téléphones de se
 * joindre directement. Le relais fait passer leur flux, **toujours chiffré de
 * bout en bout** : il transporte, il n'entend rien.
 *
 * La clé du relais reste ici. Un téléphone ne reçoit que des accès qui
 * expirent : une clé glissée dans l'application se lirait dans l'APK, et
 * n'importe qui ferait passer ses appels à nos frais.
 */

export interface ServeurIce {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface AccesRelais {
  serveurs: ServeurIce[];
  expireLe: string;
}

export type EtatRelais = 'ok' | 'acces_refuse' | 'cle_introuvable' | 'injoignable';

export interface RelaisAppels {
  /** Lève si Cloudflare refuse ou ne répond pas. */
  ouvrirUnAcces(): Promise<AccesRelais>;
  /** `ok`, ou ce qui ne va pas. Pour `/sante/appels`. */
  verifier(): Promise<EtatRelais>;
}

/** Plus long que n'importe quel appel : un accès expiré le couperait. */
const DUREE_ACCES_S = 12 * 60 * 60;
/** Le minimum admis : la vérification ne laisse rien traîner. */
const DUREE_VERIFICATION_S = 60;
/** Un appel sonne déjà : mieux vaut partir sans relais qu'attendre. */
const DELAI_MS = 5_000;

export function creerRelaisCloudflare(config: {
  cleId: string;
  secret: string;
  fetch?: typeof globalThis.fetch;
  maintenant?: () => Date;
}): RelaisAppels {
  const appeler = config.fetch ?? globalThis.fetch;
  const maintenant = config.maintenant ?? (() => new Date());

  // Pas d'identifiant joint à la demande : Cloudflare n'a pas à savoir qui
  // appelle.
  const demander = (dureeS: number) =>
    appeler(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(config.cleId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.secret}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ ttl: dureeS }),
        signal: AbortSignal.timeout(DELAI_MS),
      },
    );

  return {
    async ouvrirUnAcces() {
      const depart = maintenant().getTime();
      const reponse = await demander(DUREE_ACCES_S);
      if (!reponse.ok) throw new Error(`Relais refusé (${reponse.status})`);
      const { iceServers } = (await reponse.json()) as {
        iceServers?: ServeurIce[];
      };
      if (!Array.isArray(iceServers) || iceServers.length === 0) {
        throw new Error('Relais : réponse inattendue');
      }
      return {
        serveurs: iceServers,
        expireLe: new Date(depart + DUREE_ACCES_S * 1000).toISOString(),
      };
    },

    async verifier() {
      try {
        const reponse = await demander(DUREE_VERIFICATION_S);
        if (reponse.ok) return 'ok';
        if (reponse.status === 404) return 'cle_introuvable';
        return reponse.status >= 500 ? 'injoignable' : 'acces_refuse';
      } catch {
        return 'injoignable';
      }
    },
  };
}

/** `undefined` tant que le relais n'est pas ouvert : les appels restent directs. */
export function creerRelaisDepuisEnv(
  env: NodeJS.ProcessEnv = process.env,
): RelaisAppels | undefined {
  // Une valeur collée depuis un tableau de bord traîne volontiers une espace.
  const cleId = env['LONLONBENU_TURN_CLE_ID']?.trim();
  const secret = env['LONLONBENU_TURN_SECRET']?.trim();
  return cleId && secret ? creerRelaisCloudflare({ cleId, secret }) : undefined;
}
