import { useState } from 'react';
import { Bouton, Carte, Texte } from '@/components/ui';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { usePosition } from '@/features/presence/stores/positionStore';
import { useSouvenirs } from '../stores/souvenirsStore';
import { FormulaireSouvenir } from './FormulaireSouvenir';

interface Props {
  /** Sur l'onglet carte, on enregistre un lieu plutôt qu'un moment. */
  pourUnLieu: boolean;
}

/**
 * Ajout d'un souvenir ou d'un lieu (§8.15, §8.16).
 *
 * ## « Ici » plutôt qu'une saisie de coordonnées
 *
 * Pour un lieu, on reprend la position courante — personne ne tape une
 * latitude. Si elle n'est pas disponible, on enregistre quand même : un lieu
 * sans coordonnées reste un souvenir daté et nommé, il n'apparaît simplement
 * pas sur la carte. Refuser l'enregistrement ferait perdre le souvenir pour
 * une raison purement technique.
 */
export function AjoutSouvenir({ pourUnLieu }: Props) {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const position = usePosition((e) => e.mienne);
  const ajouter = useSouvenirs((e) => e.ajouter);
  const [ouvert, setOuvert] = useState(false);

  if (!coupleId || !partenaireId) return null;

  if (!ouvert) {
    return (
      <Bouton
        libelle={pourUnLieu ? 'Enregistrer un lieu' : 'Ajouter un souvenir'}
        icone={pourUnLieu ? 'map-pin' : 'plus'}
        onPress={() => setOuvert(true)}
      />
    );
  }

  const sorte = pourUnLieu ? 'lieu' : 'moment';

  return (
    <Carte>
      <Texte variante="surtitre">
        {pourUnLieu ? 'Un lieu à vous deux' : 'Un moment à garder'}
      </Texte>
      <FormulaireSouvenir
        sorte={sorte}
        {...(pourUnLieu
          ? {
              mention: position
                ? 'Votre position actuelle sera enregistrée.'
                : 'Position indisponible : ce lieu n’apparaîtra pas sur la carte.',
            }
          : {})}
        onValider={({ jour, titre, note, origine, ajoutees }) =>
          ajouter(
            coupleId,
            partenaireId,
            sorte,
            jour,
            {
              titre,
              note,
              ...(pourUnLieu && position
                ? { latitude: position.latitude, longitude: position.longitude }
                : {}),
              ...(origine ? { origine } : {}),
            },
            ajoutees,
          )
        }
        onFermer={() => setOuvert(false)}
      />
    </Carte>
  );
}
