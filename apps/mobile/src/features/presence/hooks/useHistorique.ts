/**
 * Ce qui se calcule sur le passé, quand le fil n'est chargé que par sa fin.
 */
import { useEffect, useMemo } from 'react';
import {
  useServeurFaitAutorite,
  useSessionServeur,
} from '@/features/reglages/stores/sessionServeurStore';
import { useChat } from '../stores/chatStore';
import {
  useAnnexesLisibles,
  useFilLisible,
  type MessageLisible,
} from './useLecturesDechiffrees';

const JOUR_MS = 86_400_000;

/**
 * Vrai quand les messages des `jours` derniers jours sont tous là. Sinon les
 * demande, une fois par relecture : le cache les garde ensuite.
 */
export function useHistoriqueCouvert(jours: number, utile: boolean): boolean {
  const connecte = useServeurFaitAutorite();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const synchroniseeLe = useChat((e) => e.synchroniseeLe);
  const completer = useChat((e) => e.completer);
  const couvert = useChat(
    (e) => !e.curseur || remonteA(e.messages[0]?.envoyeLe, jours),
  );

  useEffect(() => {
    if (!utile || couvert || !connecte || !coupleId || !synchroniseeLe) return;
    void completer(coupleId, (messages) => remonteA(messages[0]?.envoyeLe, jours));
  }, [utile, couvert, connecte, coupleId, synchroniseeLe, completer, jours]);

  return couvert;
}

function remonteA(plusAncien: string | undefined, jours: number): boolean {
  return !!plusAncien && Date.parse(plusAncien) <= Date.now() - jours * JOUR_MS;
}

/**
 * La dernière note douce reçue, même si elle précède ce qui est chargé.
 *
 * Le serveur ne sait pas ce qu'est une note douce : il faut remonter pour la
 * trouver. `noteRepere` retient jusqu'où c'est fait, et la recherche suivante
 * s'arrête là.
 */
export function useNoteRecue(): MessageLisible | undefined {
  const connecte = useServeurFaitAutorite();
  const coupleId = useSessionServeur((e) => e.coupleId);
  const moiId = useSessionServeur((e) => e.partenaireId);
  const fil = useFilLisible();
  const annexes = useAnnexesLisibles();
  const messages = useChat((e) => e.messages);
  const curseur = useChat((e) => e.curseur);
  const synchroniseeLe = useChat((e) => e.synchroniseeLe);
  const repere = useChat((e) => e.noteRepere);
  const { completer, chercherAnnexes, retenirNote } = useChat.getState();

  const dansLeFil = useMemo(
    () => fil.findLast((m) => estNoteRecue(m, moiId)),
    [fil, moiId],
  );
  const ancienne = repere?.id ? annexes.get(repere.id) : undefined;

  useEffect(() => {
    // Tant que tout n'est pas ouvert, « pas de note » ne veut rien dire.
    if (!connecte || !coupleId || !moiId || !synchroniseeLe) return;
    const plusAncien = messages[0]?.envoyeLe;
    // Un envoi en attente porte l'heure de ce téléphone, pas celle du serveur.
    const dernier = messages.findLast((m) => !m.envoi)?.envoyeLe;
    if (!plusAncien || !dernier) return;

    if (dansLeFil) {
      if (repere?.id !== dansLeFil.id || repere.jusqua < dernier) {
        retenirNote({ id: dansLeFil.id, jusqua: dernier });
      }
      return;
    }
    if (fil.length < messages.length) return;

    if (!curseur) {
      // Tout est là, et il n'y en a pas.
      if (repere?.id || repere?.jusqua !== dernier)
        retenirNote({ jusqua: dernier });
      return;
    }
    if (repere && plusAncien <= repere.jusqua) {
      if (!repere.id) return;
      if (!ancienne) {
        void chercherAnnexes(coupleId, [repere.id]);
      } else if (ancienne.retire) {
        // Retirée depuis : il faut chercher celle d'avant.
        retenirNote(undefined);
      }
      return;
    }
    void completer(coupleId, (lus) => (lus[0]?.envoyeLe ?? '') < plusAncien);
  }, [
    connecte,
    coupleId,
    moiId,
    synchroniseeLe,
    messages,
    fil,
    curseur,
    repere,
    dansLeFil,
    ancienne,
    completer,
    chercherAnnexes,
    retenirNote,
  ]);

  return (
    dansLeFil ?? (ancienne && estNoteRecue(ancienne, moiId) ? ancienne : undefined)
  );
}

const estNoteRecue = (m: MessageLisible, moiId: string | undefined): boolean =>
  m.type === 'note_douce' && m.auteurId !== moiId && !m.illisible && !m.retire;
