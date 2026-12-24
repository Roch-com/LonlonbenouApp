import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { anniversaireDansAgenda, evenementAnniversaire } from '@lonlonbenu/shared';
import { jourLocal } from '@/lib/temps';
import { useViePratique } from '@/features/vie-pratique/stores/viePratiqueStore';
import { useProfil } from '../stores/profilStore';
import { useMoi } from '../stores/sessionStore';
import { useSessionServeur } from '../stores/sessionServeurStore';

/**
 * Mon anniversaire dans l'agenda des deux, si je le veux.
 *
 * Aucun réglage n'est gardé : l'événement lui-même fait foi. Supprimé depuis
 * l'agenda, l'interrupteur s'éteint de lui-même.
 */
export function useAnniversaireAgenda() {
  const moi = useMoi();
  const naissance = useProfil((e) => e.moi.anniversaire);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const moiId = useSessionServeur((e) => e.partenaireId);
  const evenements = useViePratique((e) => e.evenements);
  const [enCours, setEnCours] = useState(false);

  const present = moiId
    ? anniversaireDansAgenda(evenements, moiId, moi.prenom)
    : undefined;

  // Sans l'agenda à jour, on proposerait d'ajouter ce qui y est déjà.
  useEffect(() => {
    if (coupleId && moiId) void useViePratique.getState().charger(coupleId, moiId);
  }, [coupleId, moiId]);

  const tenter = async (
    geste: (coupleId: string, moiId: string) => Promise<boolean>,
  ) => {
    if (!coupleId || !moiId || enCours) return;
    setEnCours(true);
    const fait = await geste(coupleId, moiId);
    setEnCours(false);
    if (!fait) {
      Alert.alert(
        'Agenda non mis à jour',
        useViePratique.getState().erreur ?? 'Réessayez dans un instant.',
      );
    }
  };

  return {
    disponible: !!naissance && !!coupleId && !!moiId,
    actif: !!present,
    enCours,

    basculer(actif: boolean) {
      const { ajouterEvenement, supprimerEvenement } = useViePratique.getState();
      if (actif && !present && naissance) {
        void tenter((c, m) =>
          ajouterEvenement(
            c,
            m,
            evenementAnniversaire(moi.prenom, naissance, jourLocal()),
          ),
        );
      } else if (!actif && present) {
        void tenter((c, m) => supprimerEvenement(c, m, present.id));
      }
    },

    /** Le profil change : l'agenda suit, seulement s'il l'annonçait déjà. */
    suivre(prenom: string, nouvelle: string) {
      if (!present) return;
      const { modifierEvenement, supprimerEvenement } = useViePratique.getState();
      if (!nouvelle) {
        void tenter((c, m) => supprimerEvenement(c, m, present.id));
      } else if (nouvelle !== naissance || prenom !== moi.prenom) {
        void tenter((c, m) =>
          modifierEvenement(c, m, present.id, {
            ...evenementAnniversaire(prenom, nouvelle, jourLocal()),
            // Une note ou un rappel ajustés à la main restent.
            ...(present.note ? { note: present.note } : {}),
            ...(present.lieu ? { lieu: present.lieu } : {}),
            ...(present.rappelHeures !== undefined
              ? { rappelHeures: present.rappelHeures }
              : {}),
          }),
        );
      }
    },
  };
}
