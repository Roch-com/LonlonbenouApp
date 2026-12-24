import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  definitionDevise,
  definitionPeriodicite,
  montantLisible,
  prochaineEcheance,
} from '@lonlonbenu/shared';
import { Bouton, Carte, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { dateLongue, jourLocal } from '@/lib/temps';
import { useFinances, useFacturesLisibles } from '../stores/financesStore';
import { Entree } from './Entree';
import { FicheFacture } from './FicheFacture';

/**
 * Pôle ③ — factures communes récurrentes (§8.11).
 *
 * ## Ce que la notification ne dira pas
 *
 * Le nom de la facture. Le serveur ne l’a jamais lue — le libellé et le
 * montant sont scellés sur les téléphones. Le rappel dit qu’une échéance
 * approche ; cet écran dit laquelle.
 */
export function SectionFactures({ onAjouter }: { onAjouter: () => void }) {
  const devise = definitionDevise(useFinances((e) => e.reglages.devise));
  const factures = useFacturesLisibles();
  const [ouverte, setOuverte] = useState<string>();
  const jour = jourLocal();

  const actives = factures.filter((f) => !f.arreteeLe);
  const arretees = factures.filter((f) => f.arreteeLe);

  return (
    <Carte>
      <Texte variante="surtitre">Nos factures communes</Texte>

      {factures.length === 0 ? (
        <View style={styles.liste}>
          <Texte variante="corpsDoux">
            Vous serez prévenus tous les deux avant l’échéance.
          </Texte>
          <Bouton
            libelle="Ajouter une facture"
            ton="secondaire"
            onPress={onAjouter}
          />
        </View>
      ) : null}

      {actives.length > 0 ? (
        <View style={styles.liste}>
          {actives.map((facture) => {
            const suivante = prochaineEcheance(facture, jour);
            return (
              <Entree
                key={facture.id}
                icone="repeat"
                titre={facture.contenu.libelle}
                valeur={montantLisible(facture.contenu.montant, devise)}
                detail={
                  suivante
                    ? `Prochaine le ${dateLongue(suivante)}`
                    : definitionPeriodicite(facture.periodicite).libelle
                }
                onOuvrir={() => setOuverte(facture.id)}
              />
            );
          })}
        </View>
      ) : null}

      {arretees.length > 0 ? (
        <View style={styles.liste}>
          <Texte variante="meta">Arrêtées</Texte>
          {arretees.map((facture) => (
            <Entree
              key={facture.id}
              icone="pause"
              titre={facture.contenu.libelle}
              onOuvrir={() => setOuverte(facture.id)}
            />
          ))}
        </View>
      ) : null}

      {ouverte ? (
        <FicheFacture
          key={ouverte}
          id={ouverte}
          onFermer={() => setOuverte(undefined)}
        />
      ) : null}
    </Carte>
  );
}

const styles = StyleSheet.create({
  liste: { marginTop: espacements.md, gap: espacements.md },
});
