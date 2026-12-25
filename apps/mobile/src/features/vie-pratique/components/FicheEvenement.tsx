import { useState } from 'react';
import {
  dateDOccurrence,
  definitionCategorieEvenement,
  DELAIS_RAPPEL,
  occurrenceDu,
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
  date,
  onFermer,
}: {
  id: string;
  /** La date touchée, si l'événement revient. À défaut, la prochaine. */
  date?: string | undefined;
  onFermer: () => void;
}) {
  const [coupleId, moiId] = useIdentifiants();
  const { prenomDe } = usePersonnes();
  const evenement = useViePratique((e) => e.evenements.find((x) => x.id === id));
  const supprimer = useViePratique((e) => e.retirerEvenement);
  const erreur = useViePratique((e) => e.erreur);
  const supprimerUneDate = useViePratique((e) => e.retirerUneDate);
  // Figé à l'ouverture : si l'autre retire cette date entre-temps, un second
  // essai ne doit pas corriger la suivante à sa place.
  const [edition, setEdition] = useState<{
    evenement: Evenement;
    seulementLe?: string;
  }>();

  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));
  if (!evenement) return null;

  const auteur = prenomDe(evenement.creePar);
  const rappel = DELAIS_RAPPEL.find((d) => d.heures === evenement.rappelHeures);
  const retour = REPETITIONS.find((r) => r.code === evenement.repetition);
  const occurrence =
    (date && occurrenceDu(evenement, date)) ||
    prochaineOccurrence(evenement, new Date().toISOString());
  const jour = dateDOccurrence(occurrence);
  const ouvrir = (quoi: NonNullable<typeof edition>) => () => {
    setEdition(quoi);
    return false;
  };

  return (
    <FeuilleActions
      visible
      onFermer={onFermer}
      titre={evenement.titre}
      sousTitre={quandPrecisement(occurrence)}
      erreur={erreur}
      titreFormulaire={
        edition?.seulementLe ? 'Modifier cette date' : 'Modifier l’événement'
      }
      formulaire={
        edition ? (
          <FormulaireEvenement
            {...edition}
            onFermer={() => setEdition(undefined)}
            // Cette date a quitté la série : la fiche n'a plus rien à montrer.
            onEnregistre={edition.seulementLe ? onFermer : undefined}
          />
        ) : undefined
      }
      actions={[
        ...(retour
          ? ([
              {
                libelle: 'Modifier cette date',
                icone: 'edit-2',
                onPress: ouvrir({ evenement: occurrence, seulementLe: jour }),
              },
              {
                libelle: 'Modifier toutes les dates',
                icone: 'repeat',
                onPress: ouvrir({ evenement }),
              },
              {
                libelle: 'Supprimer cette date',
                icone: 'x-circle',
                grave: true,
                annulable: true,
                onPress: () =>
                  supprimerUneDate(coupleId, moiId, evenement.id, jour),
              },
            ] as const)
          : ([
              {
                libelle: 'Modifier',
                icone: 'edit-2',
                onPress: ouvrir({ evenement }),
              },
            ] as const)),
        {
          libelle: retour ? 'Supprimer toutes les dates' : 'Supprimer',
          icone: 'trash-2',
          grave: true,
          annulable: true,
          ...(retour
            ? {
                question: `Supprimer « ${evenement.titre} » ?`,
                consequence: 'Toutes ses dates disparaîtront.',
              }
            : {}),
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
