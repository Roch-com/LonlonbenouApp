/**
 * Le réveil : passer à l'heure exacte, sans interroger la base entre-temps.
 *
 * La remise du matin et les messages programmés dépendaient d'une tâche
 * GitHub censée tourner toutes les dix minutes, et qui passe en pratique
 * toutes les deux à neuf heures. Balayer nous-mêmes plus souvent aurait tenu la
 * base éveillée jour et nuit — c'est ce qui l'avait mise hors service.
 *
 * On retient donc une seule chose, en mémoire : la prochaine échéance connue.
 * Chaque ajout peut l'avancer ; chaque passage rend la suivante. La base n'est
 * lue qu'à ces moments-là.
 *
 * Si le processus s'arrête, rien n'est perdu : tout est en base, et le premier
 * geste au démarrage est de rattraper ce qui est échu.
 */
import type { Depot } from '../../domaine/depot.ts';
import { prevenirLAutre, type Expediteur } from '../notifications/expedition.ts';

/** Sans échéance proche, on repasse quand même : les rappels en dépendent. */
export const PASSAGE_MAX_MS = 2 * 60 * 60_000;
/** Après un échec. Assez long pour laisser la base dormir. */
const REPRISE_MS = 15 * 60_000;

export interface Reveil {
  /** Demande à passer à cette heure-là, si rien n'est prévu plus tôt. */
  armer(quand: Date): void;
  /** Passe tout de suite, puis à chaque échéance. Avant cela, `armer` est sans effet. */
  demarrer(): void;
  arreter(): void;
}

/** `passer` rend l'heure de la prochaine échéance, s'il en connaît une. */
export function creerReveil(passer: () => Promise<Date | undefined>): Reveil {
  let actif = false;
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  let prevu = Infinity;

  function armer(instant: number): void {
    if (!actif || instant >= prevu) return;
    prevu = instant;
    clearTimeout(minuterie);
    minuterie = setTimeout(
      () => {
        prevu = Infinity;
        void sonner();
      },
      // Une seconde de grâce : arriver un cheveu trop tôt ferait un tour à vide.
      Math.max(0, instant - Date.now()) + 1000,
    );
    minuterie.unref?.();
  }

  async function sonner(): Promise<void> {
    try {
      const suivante = await passer();
      armer(Math.min(suivante?.getTime() ?? Infinity, Date.now() + PASSAGE_MAX_MS));
    } catch (erreur) {
      console.error('[reveil] passage en échec', (erreur as Error).message);
      armer(Date.now() + REPRISE_MS);
    }
  }

  return {
    armer: (quand) => armer(quand.getTime()),
    demarrer() {
      if (actif) return;
      actif = true;
      void sonner();
    },
    arreter() {
      actif = false;
      clearTimeout(minuterie);
    },
  };
}

/**
 * Remet tout ce dont l'heure est venue, et rend celle de la suite.
 */
export async function remettreCeQuiEstEchu(
  depot: Depot,
  expediteur: Expediteur,
  maintenant: Date = new Date(),
): Promise<Date | undefined> {
  const instant = maintenant.toISOString();

  for (const message of await depot.chat.programmesAAnnoncer(instant)) {
    // Marqué avant d'annoncer : si l'envoi échoue, la notification attend en
    // file ; l'ordre inverse ferait sonner deux fois après un arrêt brutal.
    await depot.chat.marquerAnnonce(message.id, instant);
    const couple = await depot.couples.parId(message.coupleId);
    if (!couple || couple.dissocieLe || message.dejaLu) continue;
    await prevenirLAutre(expediteur, couple, message.auteurId, 'message');
  }

  const echeances: number[] = [];
  for (const partenaireId of await depot.notifications.destinatairesEnAttente()) {
    await expediteur.viderLaFile(partenaireId, maintenant);
    const suite = await expediteur.prochaineRemise(partenaireId, maintenant);
    if (suite) echeances.push(suite.getTime());
  }

  const programme = await depot.chat.prochainProgramme(instant);
  if (programme) echeances.push(Date.parse(programme));

  return echeances.length > 0 ? new Date(Math.min(...echeances)) : undefined;
}
