import { useState } from 'react';
import {
  definitionCategorieEvenement,
  DELAIS_RAPPEL,
  prochaineOccurrence,
  REPETITIONS,
  type Evenement,
} from '@lonlonbenu/shared';
import { FeuilleActions, Texte } from '@/components/ui';
import { dateLongue, heure } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import { useViePratique } from '../stores/viePratiqueStore';
import { FormulaireEvenement } from './FormulaireEvenement';

/** « 4 mai 2027 · 19:00 – 22:00 », ou « du 4 mai 2027 au 6 mai 2027 ». */
function quandPrecisement(e: Evenement): string {
  if (e.journeeEntiere) {
    const fin = e.fin?.slice(0, 10);
    return fin && fin > e.debut.slice(0, 10)
      ? `Du ${dateLongue(e.debut)} au ${dateLongue(fin)}`
      : `${dateLongue(e.debut)} · toute la journée`;
  }
  return `${dateLongue(e.debut)} · ${heure(e.debut)}${e.fin ? ` – ${heure(e.fin)}` : ''}`;
}

/** La fiche d'un événement. Disparaît d'elle-même s'il est supprimé ailleurs. */
export function FicheEvenement({
  id,
  onFermer,
}: {
  id: string;
  onFermer: () => void;
}) {
  const [coupleId, moiId] = useIdentifiants();
  const { prenomDe } = usePersonnes();
  const evenement = useViePratique((e) => e.evenements.find((x) => x.id === id));
  const supprimer = useViePratique((e) => e.retirerEvenement);
  const erreur = useViePratique((e) => e.erreur);
  const [edition, setEdition] = useState(false);

  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));
  if (!evenement) return null;

  const auteur = prenomDe(evenement.creePar);
  const rappel = DELAIS_RAPPEL.find((d) => d.heures === evenement.rappelHeures);
  const retour = REPETITIONS.find((r) => r.code === evenement.repetition);

  return (
    <FeuilleActions
      visible
      onFermer={onFermer}
      titre={evenement.titre}
      sousTitre={quandPrecisement(
        prochaineOccurrence(evenement, new Date().toISOString()),
      )}
      erreur={erreur}
      titreFormulaire="Modifier l’événement"
      formulaire={
        edition ? (
          <FormulaireEvenement
            evenement={evenement}
            onFermer={() => setEdition(false)}
          />
        ) : undefined
      }
      actions={[
        {
          libelle: 'Modifier',
          icone: 'edit-2',
          onPress: () => {
            setEdition(true);
            return false;
          },
        },
        {
          libelle: 'Supprimer',
          icone: 'trash-2',
          grave: true,
          annulable: true,
          ...(retour ? { consequence: 'Toutes ses dates disparaîtront.' } : {}),
          onPress: () => supprimer(coupleId, moiId, evenement.id),
        },
      ]}
    >
      <Texte variante="petit">
        {[
          definitionCategorieEvenement(evenement.categorie).libelle,
          evenement.lieu,
          retour?.libelle,
          rappel && `Rappel : ${rappel.libelle.toLowerCase()}`,
          auteur && `Ajouté par ${auteur}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Texte>
      {evenement.note ? <Texte variante="corps">{evenement.note}</Texte> : null}
    </FeuilleActions>
  );
}
