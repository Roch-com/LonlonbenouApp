/**
 * Pôle ⑤ — où vivent les photos : Cloudflare R2, qui parle le protocole S3.
 *
 * ## Le serveur ne touche pas aux images
 *
 * Il signe une adresse à usage court, et le téléphone y dépose ou y lit
 * directement. Faire transiter les fichiers par ici doublerait leur trajet et
 * remplirait la mémoire d'une petite instance. L'image est de toute façon
 * scellée : ni ce serveur ni Cloudflare n'en verront jamais rien.
 *
 * ## Pas de bibliothèque
 *
 * Signer une adresse tient en quelques lignes de HMAC, vérifiées contre
 * l'exemple publié par AWS. Le SDK officiel pèse des dizaines de paquets pour
 * ce même calcul.
 */
import { createHash, createHmac } from 'node:crypto';
import type { TaillePhoto } from '@lonlonbenu/shared';

export interface StockagePhotos {
  /** Adresse où déposer exactement ce nombre d'octets, pas un de plus. */
  lienDepot(id: string, taille: TaillePhoto, octets: number): string;
  lienLecture(id: string, taille: TaillePhoto): string;
  /** Détruit les deux tailles. Lève si l'une d'elles a pu survivre. */
  detruire(id: string): Promise<void>;
  /** `ok`, ou ce qui ne va pas. Pour `/sante/photos`. */
  verifier(): Promise<EtatStockage>;
}

export type EtatStockage =
  'ok' | 'acces_refuse' | 'compartiment_introuvable' | 'injoignable';

export interface ConfigurationStockage {
  /** `https://<compte>.r2.cloudflarestorage.com` */
  adresse: string;
  compartiment: string;
  cleAcces: string;
  cleSecrete: string;
  region?: string;
  fetch?: typeof globalThis.fetch;
  maintenant?: () => Date;
}

/** Assez pour qu'une vidéo d'une minute parte sur un réseau lent. */
const DEPOT_S = 30 * 60;
const LECTURE_S = 5 * 60;

const sha256 = (texte: string) => createHash('sha256').update(texte).digest('hex');
const hmac = (cle: string | Buffer, texte: string) =>
  createHmac('sha256', cle).update(texte).digest();

/** RFC 3986 : `encodeURIComponent` laisse passer cinq caractères de trop. */
const coder = (texte: string) =>
  encodeURIComponent(texte).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** Adresse signée (AWS Signature v4, paramètres dans l'adresse). */
export function signerAdresse(options: {
  methode: 'GET' | 'PUT' | 'DELETE';
  /** Adresse complète de l'objet, sans paramètre. */
  adresse: string;
  cleAcces: string;
  cleSecrete: string;
  region: string;
  dureeS: number;
  quand: Date;
  /** En-têtes que la requête devra porter à l'identique. */
  entetes?: Record<string, string>;
}): string {
  const url = new URL(options.adresse);
  const horodatage = options.quand.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const jour = horodatage.slice(0, 8);
  const portee = `${jour}/${options.region}/s3/aws4_request`;

  const entetes = Object.entries({ ...options.entetes, host: url.host }).sort(
    ([a], [b]) => (a < b ? -1 : 1),
  );
  const signes = entetes.map(([nom]) => nom).join(';');

  const parametres = Object.entries({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${options.cleAcces}/${portee}`,
    'X-Amz-Date': horodatage,
    'X-Amz-Expires': String(options.dureeS),
    'X-Amz-SignedHeaders': signes,
  })
    .map(([nom, valeur]) => `${coder(nom)}=${coder(valeur)}`)
    .join('&');

  const requete = [
    options.methode,
    url.pathname,
    parametres,
    ...entetes.map(([nom, valeur]) => `${nom}:${valeur}`),
    '',
    signes,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const aSigner = ['AWS4-HMAC-SHA256', horodatage, portee, sha256(requete)].join(
    '\n',
  );

  const cle = [jour, options.region, 's3', 'aws4_request'].reduce<string | Buffer>(
    hmac,
    `AWS4${options.cleSecrete}`,
  );
  const signature = createHmac('sha256', cle).update(aSigner).digest('hex');

  return `${url.origin}${url.pathname}?${parametres}&X-Amz-Signature=${signature}`;
}

export function creerStockagePhotos(config: ConfigurationStockage): StockagePhotos {
  const appeler = config.fetch ?? globalThis.fetch;
  const maintenant = config.maintenant ?? (() => new Date());
  const base = `${config.adresse.replace(/\/+$/, '')}/${coder(config.compartiment)}`;

  const signer = (
    methode: 'GET' | 'PUT' | 'DELETE',
    chemin: string,
    dureeS: number,
    entetes?: Record<string, string>,
  ) =>
    signerAdresse({
      methode,
      adresse: `${base}/${chemin}`,
      cleAcces: config.cleAcces,
      cleSecrete: config.cleSecrete,
      region: config.region ?? 'auto',
      dureeS,
      quand: maintenant(),
      ...(entetes ? { entetes } : {}),
    });

  // Rien du couple dans le nom : la liste des fichiers n'apprend rien.
  const chemin = (id: string, taille: TaillePhoto) => `photos/${id}/${taille}`;

  return {
    lienDepot: (id, taille, octets) =>
      signer('PUT', chemin(id, taille), DEPOT_S, {
        'content-length': String(octets),
      }),

    lienLecture: (id, taille) => signer('GET', chemin(id, taille), LECTURE_S),

    async detruire(id) {
      for (const taille of ['pleine', 'vignette'] as const) {
        const reponse = await appeler(
          signer('DELETE', chemin(id, taille), LECTURE_S),
          { method: 'DELETE', signal: AbortSignal.timeout(15_000) },
        );
        // Déjà absente, c'est le résultat voulu.
        if (!reponse.ok && reponse.status !== 404) {
          throw new Error(`Destruction refusée (${reponse.status})`);
        }
      }
    },

    async verifier() {
      try {
        // Un objet qui n'existe pas : la réponse dit si la clé ouvre et si le
        // compartiment est là, sans rien lire.
        const reponse = await appeler(signer('GET', 'verification', LECTURE_S), {
          signal: AbortSignal.timeout(10_000),
        });
        const corps = await reponse.text();
        if (corps.includes('NoSuchBucket')) return 'compartiment_introuvable';
        if (reponse.ok || reponse.status === 404) return 'ok';
        return 'acces_refuse';
      } catch {
        return 'injoignable';
      }
    },
  };
}

/** `undefined` tant que le stockage n'est pas ouvert : l'album reste sans photo. */
export function creerStockageDepuisEnv(
  env: NodeJS.ProcessEnv = process.env,
): StockagePhotos | undefined {
  // Une valeur collée depuis un tableau de bord traîne volontiers une espace.
  const lire = (nom: string) => env[nom]?.trim() || undefined;
  const compte = lire('LONLONBENU_R2_COMPTE');
  // Un compartiment européen a sa propre adresse, que Cloudflare affiche.
  // Et l'adresse entière se colle facilement à la place de l'identifiant.
  const adresse =
    lire('LONLONBENU_R2_ADRESSE') ??
    (compte?.startsWith('http')
      ? compte
      : compte && `https://${compte}.r2.cloudflarestorage.com`);
  const compartiment = lire('LONLONBENU_R2_COMPARTIMENT');
  const cleAcces = lire('LONLONBENU_R2_CLE_ACCES');
  const cleSecrete = lire('LONLONBENU_R2_CLE_SECRETE');
  if (!adresse || !compartiment || !cleAcces || !cleSecrete) return undefined;
  if (!URL.canParse(adresse)) {
    // Une faute de frappe sur les photos ne doit pas emporter toute l'app.
    console.warn('[photos] LONLONBENU_R2_COMPTE illisible : photos désactivées.');
    return undefined;
  }
  // Cloudflare affiche l'adresse avec le compartiment au bout : on l'accepte.
  const { origin } = new URL(adresse);
  return creerStockagePhotos({
    adresse: origin,
    compartiment,
    cleAcces,
    cleSecrete,
  });
}
