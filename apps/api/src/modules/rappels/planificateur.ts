/**
 * Planificateur des rappels de la vie pratique.
 *
 * **C'est ici que les rappels vivent désormais, plus dans une boucle mobile.**
 * L'ancienne version tournait tant que l'app était ouverte : un rappel du matin
 * n'arrivait que si quelqu'un ouvrait l'app, c'est-à-dire à peu près jamais au
 * moment utile. Le serveur balaie les couples actifs, quoi que fassent les deux
 * téléphones.
 *
 * Le calcul reste `rappelsDus` du partagé — la même fonction, les mêmes
 * fenêtres, les mêmes clés d'idempotence. Et l'émission passe par
 * `expediteur.publier`, donc par `deciderRemise` : un rappel reste soumis au
 * mode ne pas déranger et aux fréquences choisies, exactement comme s'il venait
 * d'ailleurs. Le planificateur ne s'accorde aucun privilège.
 */

import {
  etatDuCycle,
  prochainRappelAgenda,
  rappelsDus,
  rappelsPrivesDuCycle,
} from '@lonlonbenu/shared';
import type { Depot } from '../../domaine/depot.ts';
import type { Expediteur } from '../notifications/expedition.ts';

export interface RapportRappels {
  couplesBalayes: number;
  rappelsEmis: number;
}

/**
 * Un passage complet. Idempotent : les clés déjà émises sont relues avant, et
 * enregistrées après, si bien qu'un balayage toutes les cinq minutes ne redit
 * jamais la même chose.
 */
export async function executerLesRappels(
  depot: Depot,
  expediteur: Expediteur,
  maintenant: Date = new Date(),
  /**
   * Reçoit l'heure du prochain rappel d'agenda. Après un redémarrage, c'est ce
   * passage qui retrouve les échéances que la mémoire a perdues.
   */
  armer: (quand: Date) => void = () => undefined,
): Promise<RapportRappels> {
  const couples = await depot.couples.actifs();
  let emis = 0;

  /**
   * Rappels privés du cycle : un seul destinataire, la personne concernée. Le
   * carnet n'est lu que si elle les a demandés.
   */
  const rappelsDuCycle = async (coupleId: string, dejaEmis: readonly string[]) => {
    const partage = await depot.cycle.partage(coupleId);
    if (!partage?.rappels) return [];
    const [regles, journees] = await Promise.all([
      depot.cycle.regles(coupleId),
      depot.cycle.journees(coupleId),
    ]);
    const instant = maintenant.toISOString();
    return rappelsPrivesDuCycle(
      partage,
      etatDuCycle(regles, instant, partage.dureeDeclaree, journees),
      regles,
      instant,
    ).filter((r) => !dejaEmis.includes(r.cle));
  };

  for (const enregistrement of couples) {
    const [evenements, projets, initiatives, dejaEmis, reglages, factures] =
      await Promise.all([
        depot.viePratique.evenements(enregistrement.id),
        depot.viePratique.projets(enregistrement.id),
        depot.viePratique.initiatives(enregistrement.id),
        depot.viePratique.rappelsEmis(enregistrement.id),
        depot.finances.reglages(enregistrement.id),
        depot.finances.factures(enregistrement.id),
      ]);

    const suivant = prochainRappelAgenda(evenements, maintenant.toISOString());
    if (suivant) armer(suivant);

    const [a, b] = enregistrement.couple.partenaires;
    const rappels = rappelsDus(
      {
        evenements,
        projets,
        initiatives,
        // Module éteint, pas de rappel : le §8.11 le veut « entièrement
        // optionnel et désactivable », ce qui vaut aussi pour ses notifications.
        factures: reglages?.actif ? factures : [],
      },
      [a.id, b.id],
      dejaEmis,
      maintenant.toISOString(),
    );
    const prives = await rappelsDuCycle(enregistrement.id, dejaEmis);
    if (rappels.length === 0 && prives.length === 0) continue;

    // Un rappel commun s'adresse aux deux, celui d'une surprise à son auteur
    // seul : c'est `rappelsDus` qui le décide, et le planificateur le respecte.
    await expediteur.publier(
      [
        ...rappels.flatMap((rappel) =>
          rappel.destinataires.map((destinataireId) => ({
            destinataireId,
            categorie: 'rappel' as const,
            texte: rappel.texte,
          })),
        ),
        ...prives.map(({ destinataireId, texte }) => ({
          destinataireId,
          categorie: 'rappel' as const,
          texte,
        })),
      ],
      maintenant,
    );

    await depot.viePratique.noterRappelsEmis(
      enregistrement.id,
      [...rappels, ...prives].map((r) => r.cle),
    );
    emis += rappels.length + prives.length;
  }

  return { couplesBalayes: couples.length, rappelsEmis: emis };
}

/** Intervalle du balayage en production. */
export const INTERVALLE_RAPPELS_MS = 5 * 60_000;

/**
 * Cadence lue dans l'environnement, en minutes. `0` éteint le balayage interne.
 *
 * Ce réglage existe parce que sa valeur par défaut a mis la base à terre.
 * Le balayage interroge PostgreSQL toutes les cinq minutes, et Neon suspend
 * son calcul après cinq minutes d'inactivité : la base ne s'endormait donc
 * jamais, et tournait vingt-quatre heures sur vingt-quatre. Le palier gratuit
 * compte des heures de calcul ; il a fini par les refuser toutes, avec le code
 * 53000 — « quota dépassé ». Plus personne ne pouvait se connecter.
 *
 * À zéro, c'est la tâche planifiée externe qui appelle `/taches/rappels` et
 * décide seule de la cadence. La base peut alors dormir entre deux passages.
 */
export function intervalleDepuisEnv(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const brut = env['LONLONBENU_RAPPELS_INTERVALLE_MIN'];
  if (brut === undefined || brut.trim() === '') return INTERVALLE_RAPPELS_MS;

  const minutes = Number(brut);
  if (!Number.isFinite(minutes) || minutes < 0) {
    console.warn(
      `[rappels] LONLONBENU_RAPPELS_INTERVALLE_MIN illisible (« ${brut} ») :`,
      'on garde cinq minutes.',
    );
    return INTERVALLE_RAPPELS_MS;
  }
  return minutes * 60_000;
}

/**
 * Démarre le balayage périodique. Rend une fonction d'arrêt — un serveur qui
 * ne sait pas s'arrêter proprement laisse des minuteries derrière lui.
 */
export function demarrerLePlanificateur(
  depot: Depot,
  expediteur: Expediteur,
  intervalleMs: number = INTERVALLE_RAPPELS_MS,
): () => void {
  // Zéro n'est pas une cadence : c'est l'extinction. `setInterval(…, 0)`
  // balaierait en boucle serrée — exactement le contraire de ce qu'on demande.
  if (intervalleMs <= 0) return () => undefined;

  const minuterie = setInterval(() => {
    executerLesRappels(depot, expediteur).catch((erreur) => {
      console.error('[rappels] balayage en échec', erreur);
    });
  }, intervalleMs);

  // Ne pas retenir le processus à lui seul.
  minuterie.unref?.();
  return () => clearInterval(minuterie);
}
