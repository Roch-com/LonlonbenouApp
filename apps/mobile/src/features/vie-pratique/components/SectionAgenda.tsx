import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  dateDOccurrence,
  definitionCategorieEvenement,
  evenementsAVenir,
  evenementsPasses,
  grouperParJour,
  quand,
  type Evenement,
  type SorteMarque,
} from '@lonlonbenu/shared';
import { BoutonAjout } from '@/components/chrome';
import { Bouton, Carte, EtatVide, FeuilleModale, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { enTitre, heure } from '@/lib/temps';
import { usePersonnes } from '../hooks/usePersonnes';
import { useViePratique } from '../stores/viePratiqueStore';
import { Entree } from './Entree';
import { FicheEvenement } from './FicheEvenement';
import { FicheProjet } from './FicheProjet';
import { FicheSortie } from './FicheSortie';
import { FormulaireEvenement } from './FormulaireEvenement';
import { VueCalendrier } from './VueCalendrier';

const PASSES_VISIBLES = 5;

/** Pôle ③ — Calendrier partagé (P0). */
export function SectionAgenda() {
  const { prenomDe } = usePersonnes();
  const evenements = useViePratique((e) => e.evenements);

  const [ajout, setAjout] = useState(false);
  const [ouvert, setOuvert] = useState<{
    sorte: SorteMarque;
    id: string;
    date?: string | undefined;
  }>();
  const fermer = () => setOuvert(undefined);
  const ouvrirEvenement = (e: Evenement) =>
    setOuvert({ sorte: 'evenement', id: e.id, date: dateDOccurrence(e) });
  const [tousLesPasses, setTousLesPasses] = useState(false);

  const maintenant = new Date().toISOString();
  const aVenir = grouperParJour(evenementsAVenir(evenements, maintenant));
  const passes = evenementsPasses(evenements, maintenant);
  const passesAffiches = tousLesPasses ? passes : passes.slice(0, PASSES_VISIBLES);

  return (
    <View style={styles.section}>
      <BoutonAjout libelle="Ajouter un événement" onPress={() => setAjout(true)} />

      {/* La vue mensuelle d’abord : c’est elle qui réunit ce que les trois
          sections tiennent séparément, et la liste qui suit détaille. */}
      <VueCalendrier
        onOuvrir={(sorte, id, date) => setOuvert({ sorte, id, date })}
      />

      {aVenir.length === 0 ? (
        <>
          <EtatVide icone="calendar">Rien de prévu pour l’instant.</EtatVide>
          <Bouton
            libelle="Ajouter un événement"
            ton="secondaire"
            onPress={() => setAjout(true)}
          />
        </>
      ) : (
        aVenir.map((journee) => (
          <Carte key={journee.jour}>
            <Texte variante="surtitre">
              {enTitre(quand(journee.jour, maintenant))}
            </Texte>
            <View style={styles.liste}>
              {journee.evenements.map((evenement) => {
                const auteur = prenomDe(evenement.creePar);
                return (
                  <Entree
                    key={evenement.id}
                    emoji={definitionCategorieEvenement(evenement.categorie).emoji}
                    titre={evenement.titre}
                    detail={[
                      evenement.journeeEntiere
                        ? 'Toute la journée'
                        : heure(evenement.debut),
                      evenement.lieu,
                      auteur && `par ${auteur}`,
                      evenement.rappelHeures !== undefined && 'rappel',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    onOuvrir={() => ouvrirEvenement(evenement)}
                  />
                );
              })}
            </View>
          </Carte>
        ))
      )}

      {passes.length > 0 ? (
        <Carte discrete>
          <Texte variante="surtitre">Derniers passés</Texte>
          <View style={styles.liste}>
            {passesAffiches.map((evenement) => (
              <Entree
                key={evenement.id}
                emoji={definitionCategorieEvenement(evenement.categorie).emoji}
                titre={evenement.titre}
                detail={quand(evenement.debut.slice(0, 10), maintenant)}
                onOuvrir={() => ouvrirEvenement(evenement)}
              />
            ))}
          </View>
          {passes.length > passesAffiches.length ? (
            <Bouton
              libelle="Tout voir"
              ton="discret"
              onPress={() => setTousLesPasses(true)}
            />
          ) : null}
        </Carte>
      ) : null}

      {ajout ? (
        <FeuilleModale
          visible
          onFermer={() => setAjout(false)}
          titre="Nouvel événement"
        >
          <FormulaireEvenement onFermer={() => setAjout(false)} />
        </FeuilleModale>
      ) : null}
      {ouvert?.sorte === 'evenement' ? (
        <FicheEvenement
          key={ouvert.id}
          id={ouvert.id}
          date={ouvert.date}
          onFermer={fermer}
        />
      ) : null}
      {ouvert?.sorte === 'jalon' ? (
        <FicheProjet key={ouvert.id} id={ouvert.id} onFermer={fermer} />
      ) : null}
      {ouvert?.sorte === 'initiative' ? (
        <FicheSortie key={ouvert.id} id={ouvert.id} onFermer={fermer} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: espacements.md },
  liste: { marginTop: espacements.md, gap: espacements.md },
});
