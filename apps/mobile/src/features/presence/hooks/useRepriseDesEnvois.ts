import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { delaiDeReprise } from '@/lib/envois';
import { useChat } from '../stores/chatStore';

/**
 * Renvoie les messages restés sur ce téléphone, dès que c'est possible.
 *
 * À la racine : on a pu quitter la conversation, ou l'application, avant le
 * retour du réseau. Rien ne tourne quand rien n'attend, ni en arrière-plan.
 */
export function useRepriseDesEnvois(): void {
  const jeton = useSessionServeur((e) => !!e.jetonAcces);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const moiId = useSessionServeur((e) => e.partenaireId);
  const aEnvoyer = useChat((e) =>
    e.messages.some((m) => m.envoi && m.envoi.etat !== 'echec'),
  );
  // Une lecture qui aboutit prouve que le réseau est revenu.
  const synchroniseeLe = useChat((e) => e.synchroniseeLe);

  useEffect(() => {
    if (!jeton || !coupleId || !moiId || !aEnvoyer) return;

    let vivant = true;
    let essai = 0;
    let minuterie: ReturnType<typeof setTimeout> | undefined;

    const tenter = async () => {
      clearTimeout(minuterie);
      if (AppState.currentState !== 'active') return;
      await useChat.getState().reprendreLesEnvois(coupleId, moiId);
      if (!vivant) return;
      clearTimeout(minuterie);
      minuterie = setTimeout(() => void tenter(), delaiDeReprise(essai++));
    };

    void tenter();
    const retour = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') void tenter();
    });
    return () => {
      vivant = false;
      clearTimeout(minuterie);
      retour.remove();
    };
  }, [jeton, coupleId, moiId, aEnvoyer, synchroniseeLe]);
}
