import { demarrerLaSurveillance } from './surveillance.ts';

// En premier, avant tout autre import applicatif : une erreur survenue pendant
// le montage du serveur est la plus difficile à diagnostiquer à distance, et
// c'est précisément celle qu'on perdrait en initialisant plus tard.
const surveille = demarrerLaSurveillance();

import { type Pool } from 'pg';
import { creerServeur } from './serveur.ts';
import { chargerPaire } from './securite/oauth/cles.ts';
import { normaliserPem } from './securite/pem.ts';
import { creerDepotPostgres, creerPool } from './domaine/depotPostgres.ts';
import { creerDepotOAuthPostgres } from './securite/oauth/depotOAuthPostgres.ts';
import { preparerLaBase } from './db/preparation.ts';
import {
  demarrerLePlanificateur,
  intervalleDepuisEnv,
} from './modules/rappels/planificateur.ts';
import { creerTransportDepuisEnv } from './modules/notifications/transportDepuisEnv.ts';
import { creerRelaisDepuisEnv } from './modules/appels/relais.ts';
import { creerStockageDepuisEnv } from './modules/memoire/stockagePhotos.ts';
import { lireAnnonceDepuisEnv } from './modules/version/version.routes.ts';
import { creerCourrierDepuisEnv } from './modules/courrier/courrier.ts';

function requis(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) {
    console.error(
      `${nom} est requis. Aucune valeur par défaut n’est fournie : ` +
        'un secret de développement finit toujours par se retrouver en production.',
    );
    process.exit(1);
  }
  return valeur;
}

const urlBase = requis('DATABASE_URL');
const clePriveePem = requis('LONLONBENU_CLE_PRIVEE_PEM');
const emetteur = requis('LONLONBENU_OAUTH_EMETTEUR');
const audience = process.env['LONLONBENU_OAUTH_AUDIENCE'] ?? 'lonlonbenu-api';
const clients = (process.env['LONLONBENU_OAUTH_CLIENTS'] ?? 'lonlonbenu-mobile')
  .split(',')
  .map((c) => c.trim())
  .filter(Boolean);

/**
 * `auto` suffit dans les deux cas courants : pas de TLS vers une base locale,
 * TLS dès que l'hôte est distant. `LONLONBENU_DB_SSL` permet de forcer l'un ou
 * l'autre si un hébergeur sort de ce cadre.
 */
const modeSsl = (process.env['LONLONBENU_DB_SSL'] ?? 'auto') as
  'auto' | 'requis' | 'aucun';

const pool: Pool = creerPool({ connectionString: urlBase, ssl: modeSsl });

/**
 * On n'attend plus la base pour démarrer.
 *
 * Elle est préparée en tâche de fond : si elle est injoignable, le serveur
 * monte quand même, le dit sur /sante/base, et réessaie seul jusqu'à ce
 * qu'elle revienne. Attendre ici faisait qu'une base absente emportait
 * l'application entière — et avec elle tout moyen de savoir pourquoi.
 */
const { etat: etatBase, premierEssai } = preparerLaBase(pool);

const { clePrivee, clePublique } = chargerPaire(normaliserPem(clePriveePem));

const secretTaches = process.env['LONLONBENU_SECRET_TACHES'];

console.log(
  surveille
    ? 'Suivi des erreurs actif.'
    : 'Suivi des erreurs inactif (SENTRY_DSN absente).',
);

const { courrier, fournisseur } = creerCourrierDepuisEnv();
console.log(
  fournisseur === 'aucun'
    ? 'Aucun envoi de courriel configuré : les codes de réinitialisation ne partiront pas.'
    : `Envoi de courriel par ${fournisseur}.`,
);

const { transport, plateformes } = creerTransportDepuisEnv();
if (plateformes.length === 0) {
  console.warn(
    'Aucun transport push configuré : les notifications resteront dans le journal ' +
      'de l’app, sans jamais atteindre un écran verrouillé. ' +
      'Voir apps/api/README.md, section « Notifications push ».',
  );
} else {
  console.log(`Transport push gréé pour : ${plateformes.join(', ')}`);
}

const stockagePhotos = creerStockageDepuisEnv();
console.log(
  stockagePhotos
    ? 'Stockage des photos configuré.'
    : 'Stockage des photos absent : l’album n’accepte que du texte.',
);

const relaisAppels = creerRelaisDepuisEnv();
console.log(
  relaisAppels
    ? 'Relais des appels configuré.'
    : 'Relais des appels absent : ils ne passent qu’en liaison directe.',
);

const { annonce: annonceVersion, invalides } = lireAnnonceDepuisEnv();
if (invalides.length > 0) {
  console.warn(`Aucune version annoncée, à corriger : ${invalides.join(', ')}.`);
} else {
  console.log(
    annonceVersion
      ? `Version annoncée aux téléphones : ${annonceVersion.derniere}.`
      : 'Aucune version annoncée.',
  );
}

const { app, depot, expediteur, reveil } = await creerServeur({
  // `SELECT 1` emprunte le même pool que le reste : si la connexion est
  // refusée, la route de santé le dit avec la même erreur que les vraies
  // requêtes, et non une erreur de son cru.
  verifierLaBase: async () => {
    await pool.query('SELECT 1');
    // Répondre depuis le pool ne suffit pas : tant que le schéma n'est pas
    // appliqué, les routes qui lisent la base échoueront quand même.
    if (!etatBase.prete) {
      throw Object.assign(new Error('schéma pas encore appliqué'), {
        code: '57P03',
      });
    }
  },
  depot: creerDepotPostgres(pool),
  depotOAuth: creerDepotOAuthPostgres(pool),
  oauth: { emetteur, audience, clientsAutorises: clients, clePrivee, clePublique },
  transport,
  plateformesPush: plateformes,
  courrier,
  ...(stockagePhotos ? { stockagePhotos } : {}),
  ...(relaisAppels ? { relaisAppels } : {}),
  ...(annonceVersion ? { annonceVersion } : {}),
  ...(secretTaches ? { secretTaches } : {}),
});

/**
 * Balayage des rappels. Il tourne dans le processus du serveur, ce qui suffit
 * à une seule instance ; à plusieurs, il faudra le confier à une tâche
 * planifiée externe qui appelle `/taches/rappels` — d'où l'existence de cette
 * route. Deux instances qui balaient en parallèle ne dupliqueraient rien (les
 * clés d'idempotence sont en base), mais autant ne pas travailler pour rien.
 */
const intervalleRappels = intervalleDepuisEnv();
console.log(
  intervalleRappels > 0
    ? `Balayage des rappels toutes les ${intervalleRappels / 60_000} min, dans ce processus. ` +
        'Il interroge la base à chaque passage : une cadence plus courte que la ' +
        'mise en veille de la base la tient éveillée en permanence.'
    : 'Balayage interne éteint : les rappels attendent un appel externe à /taches/rappels.',
);
const arreterLePlanificateur = demarrerLePlanificateur(
  depot,
  expediteur,
  intervalleRappels,
);
// Une fois le schéma en place : rattrape ce qui a échu pendant l'arrêt, puis
// passe à l'heure exacte de chaque échéance.
void premierEssai.then(() => reveil.demarrer());

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    arreterLePlanificateur();
    reveil.arreter();
    void app.close().then(() => process.exit(0));
  });
}

// Les hébergeurs imposent le port par l'environnement : le coder en dur ferait
// échouer le contrôle de santé et le déploiement serait déclaré mort-né.
const port = Number(process.env['PORT'] ?? 3000);

try {
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`API LONLONBENU à l’écoute sur :${port}`);
} catch (erreur) {
  console.error(erreur);
  process.exit(1);
}
