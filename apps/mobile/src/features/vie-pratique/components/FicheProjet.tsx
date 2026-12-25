import { useState } from 'react';
import {
  definitionCategorieProjet,
  definitionDevise,
  encoreSecret,
  jalonFait,
  quand,
} from '@lonlonbenu/shared';
import { FeuilleActions, Texte } from '@/components/ui';
import { dateLongue } from '@/lib/temps';
import { useErreurDeFeuille } from '../hooks/useErreurDeFeuille';
import { useIdentifiants } from '../hooks/useIdentifiants';
import { usePersonnes } from '../hooks/usePersonnes';
import { useBudgetsLisibles, useFinances } from '../stores/financesStore';
import { useViePratique } from '../stores/viePratiqueStore';
import { EnveloppeProjet } from './EnveloppeProjet';
import { EtapesProjet } from './EtapesProjet';
import { FormulaireJalon } from './FormulaireJalon';
import { FormulaireMontant } from './FormulaireMontant';
import { FormulaireProjet } from './FormulaireProjet';

type Edition = 'projet' | 'nouvelle_etape' | 'etape' | 'enveloppe';

const TITRES: Record<Edition, string> = {
  projet: 'Modifier le projet',
  nouvelle_etape: 'Nouvelle étape',
  etape: 'Modifier l’étape',
  enveloppe: 'Enveloppe du projet',
};

/**
 * La fiche d'un projet, et celle de ses étapes.
 *
 * Tout tient dans une seule feuille : l'étape touchée remplace le projet, et
 * fermer y ramène. Deux `Modal` superposées se bloquent sur iOS.
 */
export function FicheProjet({
  id,
  onFermer,
}: {
  id: string;
  onFermer: () => void;
}) {
  const [coupleId, moiId] = useIdentifiants();
  const { autre, prenomDe } = usePersonnes();
  const projet = useViePratique((e) => e.projets.find((p) => p.id === id));
  const {
    archiverProjet,
    cocherJalon,
    deplacerJalon,
    supprimerJalon,
    supprimerProjet,
  } = useViePratique.getState();
  const erreurProjet = useViePratique((e) => e.erreur);
  const erreurFinances = useFinances((e) => e.erreur);
  const reglages = useFinances((e) => e.reglages);
  const { definirBudget, supprimerBudget } = useFinances.getState();
  const budget = useBudgetsLisibles().get(id);
  useErreurDeFeuille(useViePratique((e) => e.oublierErreur));
  useErreurDeFeuille(useFinances((e) => e.oublierErreur));

  const [edition, setEdition] = useState<Edition>();
  const [etapeId, setEtapeId] = useState<string>();

  if (!projet) return null;

  const erreur = erreurProjet ?? erreurFinances;
  const finirEdition = () => setEdition(undefined);
  const editer = (quoi: Edition) => () => {
    setEdition(quoi);
    return false;
  };

  const rang = projet.jalons.findIndex((j) => j.id === etapeId);
  const etape = projet.jalons[rang];

  const formulaire =
    edition === 'projet' ? (
      <FormulaireProjet projet={projet} onFermer={finirEdition} />
    ) : edition === 'nouvelle_etape' ? (
      <FormulaireJalon projetId={id} onFermer={finirEdition} />
    ) : edition === 'etape' && etape ? (
      <FormulaireJalon projetId={id} jalon={etape} onFermer={finirEdition} />
    ) : edition === 'enveloppe' ? (
      <FormulaireMontant
        etiquette="Enveloppe"
        actuel={budget}
        devise={definitionDevise(reglages.devise)}
        onEnregistrer={(montant) => definirBudget(coupleId, moiId, id, montant)}
        onFermer={finirEdition}
      />
    ) : undefined;
  const feuille = {
    visible: true,
    erreur,
    formulaire,
    ...(edition ? { titreFormulaire: TITRES[edition] } : {}),
  };

  if (etape) {
    const fait = jalonFait(etape);
    const cochePar = prenomDe(etape.faitPar);
    const deplacer = (sens: 'haut' | 'bas') => async () => {
      await deplacerJalon(coupleId, moiId, id, etape.id, sens);
      return false;
    };
    return (
      <FeuilleActions
        {...feuille}
        onFermer={() => {
          setEtapeId(undefined);
          finirEdition();
        }}
        titre={etape.titre}
        sousTitre={`Étape ${rang + 1} sur ${projet.jalons.length}`}
        actions={[
          {
            libelle: fait ? 'Pas encore faite' : 'C’est fait',
            icone: fait ? 'rotate-ccw' : 'check',
            onPress: () => cocherJalon(coupleId, moiId, id, etape.id, !fait),
          },
          { libelle: 'Modifier', icone: 'edit-2', onPress: editer('etape') },
          ...(rang > 0
            ? [
                {
                  libelle: 'Monter',
                  icone: 'arrow-up' as const,
                  onPress: deplacer('haut'),
                },
              ]
            : []),
          ...(rang < projet.jalons.length - 1
            ? [
                {
                  libelle: 'Descendre',
                  icone: 'arrow-down' as const,
                  onPress: deplacer('bas'),
                },
              ]
            : []),
          {
            libelle: 'Supprimer',
            icone: 'trash-2',
            grave: true,
            annulable: true,
            onPress: () => supprimerJalon(coupleId, moiId, id, etape.id),
          },
        ]}
      >
        <Texte variante="petit">
          {[
            etape.echeance ? dateLongue(etape.echeance) : 'Sans date',
            etape.assigneA ? prenomDe(etape.assigneA) : 'À deux',
            fait && (cochePar ? `Cochée par ${cochePar}` : 'Faite'),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Texte>
      </FeuilleActions>
    );
  }

  const secret = encoreSecret(projet);
  const range = !!projet.archiveLe;

  return (
    <FeuilleActions
      {...feuille}
      onFermer={onFermer}
      titre={projet.titre}
      {...(projet.intention ? { sousTitre: projet.intention } : {})}
      actions={[
        {
          libelle: 'Ajouter une étape',
          icone: 'plus',
          onPress: editer('nouvelle_etape'),
        },
        ...(reglages.actif
          ? [
              {
                libelle: budget ? 'Modifier l’enveloppe' : 'Fixer une enveloppe',
                icone: 'credit-card' as const,
                onPress: editer('enveloppe'),
              },
            ]
          : []),
        ...(reglages.actif && budget
          ? [
              {
                libelle: 'Retirer l’enveloppe',
                icone: 'x-circle' as const,
                grave: true,
                question: `Retirer l’enveloppe de « ${projet.titre} » ?`,
                consequence: 'Les dépenses notées restent.',
                onPress: async () => {
                  await supprimerBudget(coupleId, moiId, id);
                  return false;
                },
              },
            ]
          : []),
        { libelle: 'Modifier', icone: 'edit-2', onPress: editer('projet') },
        {
          libelle: range ? 'Reprendre ce projet' : 'Ranger dans les terminés',
          icone: range ? 'rotate-ccw' : 'archive',
          onPress: () => archiverProjet(coupleId, moiId, id, !range),
        },
        {
          libelle: 'Supprimer',
          icone: 'trash-2',
          grave: true,
          annulable: true,
          ...(projet.jalons.length > 0 || budget
            ? { consequence: 'Ses étapes et son enveloppe partent avec lui.' }
            : {}),
          onPress: () => supprimerProjet(coupleId, moiId, id),
        },
      ]}
    >
      <Texte variante="petit">
        {[
          projet.categorie && definitionCategorieProjet(projet.categorie).libelle,
          projet.echeance &&
            `Pour ${quand(projet.echeance, new Date().toISOString())}`,
          secret &&
            `Caché à ${autre.prenom} jusqu’au ${dateLongue(projet.revelerLe!)}`,
          range && `Terminé le ${dateLongue(projet.archiveLe!)}`,
        ]
          .filter(Boolean)
          .join(' · ') || 'Commun à vous deux'}
      </Texte>
      <EtapesProjet
        jalons={projet.jalons}
        prenomDe={prenomDe}
        onCocher={(jalonId, fait) =>
          void cocherJalon(coupleId, moiId, id, jalonId, fait)
        }
        onOuvrir={setEtapeId}
      />
      <EnveloppeProjet projetId={id} />
    </FeuilleActions>
  );
}
