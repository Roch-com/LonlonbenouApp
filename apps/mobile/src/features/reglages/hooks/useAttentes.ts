import type { ComponentProps } from 'react';
import type { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { cheminPour } from '@lonlonbenu/shared';
import { useConfidencesNonLues } from '@/features/croissance/stores/confidencesStore';
import { useMessagesNonLus } from '@/features/presence/stores/chatStore';
import { useNotifications } from '../stores/notificationsStore';
import { useSessionServeur } from '../stores/sessionServeurStore';
import { useAutre, useMoi } from '../stores/sessionStore';

export interface Attente {
  cle: string;
  icone: ComponentProps<typeof Feather>['name'];
  titre: string;
  detail: string;
  nombre: number;
  ouvrir: () => void;
}

const pluriel = (n: number) => (n > 1 ? 's' : '');

/**
 * Ce qui attend cette personne, avec l'endroit où le lire.
 *
 * Une seule source pour la cloche et pour l'accueil : comptées chacune de leur
 * côté, elles finissaient par annoncer des nombres différents.
 */
export function useAttentes(): Attente[] {
  const router = useRouter();
  const moi = useMoi();
  const autre = useAutre();
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const messages = useMessagesNonLus(partenaireId ?? '');
  const confidences = useConfidencesNonLues();
  const changements = useNotifications(
    (e) => e.journal.filter((n) => n.destinataireId === moi.id && !n.lueLe).length,
  );
  const marquerLues = useNotifications((e) => e.marquerLues);

  const attentes: Attente[] = [
    {
      cle: 'messages',
      icone: 'message-circle',
      titre: `${messages} message${pluriel(messages)}`,
      detail: `De ${autre.prenom}, dans votre conversation`,
      nombre: messages,
      ouvrir: () => router.navigate(cheminPour('message') as never),
    },
    {
      cle: 'confidences',
      icone: 'feather',
      titre: `${confidences} confidence${pluriel(confidences)}`,
      detail: `${autre.prenom} vous a écrit`,
      nombre: confidences,
      ouvrir: () => router.navigate(cheminPour('confidence') as never),
    },
    {
      cle: 'changements',
      icone: 'bell',
      titre: `${changements} changement${pluriel(changements)}`,
      detail: 'Dans votre espace commun',
      nombre: changements,
      ouvrir: () => {
        // Ouvrir la liste, c'est l'avoir vue.
        marquerLues(moi.id);
        router.navigate('/nous');
      },
    },
  ];
  return attentes.filter((a) => a.nombre > 0);
}
