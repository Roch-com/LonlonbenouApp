import { useEffect } from 'react';
import { useAppels } from '../stores/appelStore';
import { useChat } from '../stores/chatStore';
import { ecouterLeCanal } from '../services/signalisation';
import type { EpingleServeur, MessageScelle } from '../api/chat.api';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { useOuvertureNotifications } from '@/features/reglages/hooks/useOuvertureNotifications';
import { useSynchroPreferences } from '@/features/reglages/hooks/useSynchroPreferences';
import { useRepriseDesEnvois } from '../hooks/useRepriseDesEnvois';
import { AppelEcran } from '../screens/AppelEcran';

/**
 * Tient le canal de signalisation ouvert et pose l'écran d'appel par-dessus
 * tout le reste.
 *
 * ## Pourquoi à la racine
 *
 * Un appel entrant doit s'afficher quel que soit l'écran où l'on se trouve.
 * Brancher le canal dans la conversation ne ferait sonner que si elle est
 * ouverte, ce qui n'est jamais le cas au moment où l'on est appelé.
 *
 * ## Les clés se chargent ici, pas ailleurs
 *
 * La négociation est scellée avec la clé du couple. Une première version
 * attendait que `useChat` la fournisse — mais ce store ne la charge qu'à
 * l'ouverture de la conversation. Résultat : tant qu'on n'était pas passé par
 * le chat depuis le démarrage, le canal ne s'ouvrait jamais et **aucun appel
 * n'aboutissait**, sans que rien à l'écran ne l'explique.
 *
 * Cette couche réclame donc les clés elle-même. `preparerLesCles` republie la
 * clé publique de l'appareil, ce qui est sans effet si elle n'a pas changé et
 * répare le cas où la première publication avait échoué.
 */
export function CoucheAppel() {
  const jeton = useSessionServeur((e) => e.jetonAcces);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const clePubliqueAutre = useChat((e) => e.cles?.autre);
  const preparerLesCles = useChat((e) => e.preparerLesCles);
  const integrer = useChat((e) => e.integrer);
  const integrerEpingle = useChat((e) => e.integrerEpingle);

  // Ici et non à la racine : cette couche vit sous le verrou, et toucher une
  // notification ne doit pas permettre de passer à côté.
  useOuvertureNotifications();
  useSynchroPreferences();
  useRepriseDesEnvois();

  const appel = useAppels((e) => e.appel);
  const brancher = useAppels((e) => e.brancher);
  const definirCle = useAppels((e) => e.definirCle);
  const debrancher = useAppels((e) => e.debrancher);

  // Les clés d'abord, sans attendre que la conversation soit ouverte.
  useEffect(() => {
    if (!coupleId || clePubliqueAutre) return;
    void preparerLesCles(coupleId);
  }, [coupleId, clePubliqueAutre, preparerLesCles]);

  // Le canal d'abord, sans attendre les clés : un socket fermé ne sonne pas,
  // et rien à l'écran n'expliquerait pourquoi.
  // Un jeton renouvelé rouvre le canal sans rien raccrocher : le renouvellement
  // tombe toutes les quelques minutes, donc souvent au milieu d'un appel.
  useEffect(() => {
    if (!jeton || !coupleId) debrancher();
    else brancher(jeton, coupleId);
  }, [jeton, coupleId, brancher, debrancher]);

  useEffect(() => debrancher, [debrancher]);

  // La clé suit quand elle est là. Elle ne sert qu'à sceller la négociation.
  useEffect(() => {
    if (clePubliqueAutre) definirCle(clePubliqueAutre);
  }, [clePubliqueAutre, definirCle]);

  /**
   * Les messages poussés par le serveur.
   *
   * Écoutés ici et non dans la conversation : un message doit entrer dans le
   * fil même quand on regarde ailleurs, sans quoi le compteur de non-lus et
   * l'accueil resteraient en retard jusqu'à l'ouverture du chat.
   */
  useEffect(
    () =>
      ecouterLeCanal((message) => {
        if (message.sorte === 'message') {
          integrer(message.message as MessageScelle);
        } else if (message.sorte === 'epingle') {
          integrerEpingle(
            (message.epingle ?? undefined) as EpingleServeur | undefined,
          );
        }
      }),
    [integrer, integrerEpingle],
  );

  if (!appel) return null;
  return <AppelEcran />;
}
