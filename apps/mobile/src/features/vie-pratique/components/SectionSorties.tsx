import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  definitionCategorieSortie,
  idees,
  journal,
  prevues,
  quand,
  type Initiative,
} from '@lonlonbenu/shared';
import { BoutonAjout } from '@/components/chrome';
import { Bouton, Carte, EtatVide, FeuilleModale, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { dateLongue } from '@/lib/temps';
import { usePersonnes } from '../hooks/usePersonnes';
import { useViePratique } from '../stores/viePratiqueStore';
import { Entree } from './Entree';
import { FicheSortie } from './FicheSortie';
import { FormulaireSortie } from './FormulaireSortie';

const VECUES_VISIBLES = 12;

/** Pôle ③ — Initiatives & sorties (§8.12) : envies, dates, journal. */
export function SectionSorties() {
  const { prenomDe } = usePersonnes();
  const initiatives = useViePratique((e) => e.initiatives);
  const [ajout, setAjout] = useState(false);
  const [ouverte, setOuverte] = useState<string>();
  const [toutLeJournal, setToutLeJournal] = useState(false);

  const maintenant = new Date().toISOString();
  const aVenir = prevues(initiatives);
  const envies = idees(initiatives);
  const vecues = journal(initiatives);
  const vecuesAffichees = toutLeJournal ? vecues : vecues.slice(0, VECUES_VISIBLES);

  const liste = (sorties: Initiative[], detail: (i: Initiative) => string) => (
    <View style={styles.liste}>
      {sorties.map((sortie) => (
        <Entree
          key={sortie.id}
          emoji={definitionCategorieSortie(sortie.categorie).emoji}
          titre={sortie.titre}
          detail={detail(sortie)}
          onOuvrir={() => setOuverte(sortie.id)}
        >
          {sortie.etat === 'vecue' && sortie.souvenir ? (
            <Texte variante="corpsDoux" numberOfLines={2} style={styles.souvenir}>
              « {sortie.souvenir} »
            </Texte>
          ) : null}
        </Entree>
      ))}
    </View>
  );

  return (
    <View style={styles.section}>
      <BoutonAjout libelle="Ajouter une sortie" onPress={() => setAjout(true)} />

      {initiatives.length === 0 ? (
        <>
          <EtatVide icone="compass">
            Vos envies de sorties, puis vos souvenirs.
          </EtatVide>
          <Bouton
            libelle="Ajouter une sortie"
            ton="secondaire"
            onPress={() => setAjout(true)}
          />
        </>
      ) : null}

      {aVenir.length > 0 ? (
        <Carte>
          <Texte variante="surtitre">Prévu</Texte>
          {liste(aVenir, (i) =>
            i.prevuePour ? quand(i.prevuePour, maintenant) : 'Sans date',
          )}
        </Carte>
      ) : null}

      {envies.length > 0 ? (
        <Carte>
          <Texte variante="surtitre">Envies</Texte>
          {liste(envies, (i) => {
            const auteur = prenomDe(i.proposeePar);
            return auteur ? `Proposée par ${auteur}` : 'Sans date';
          })}
        </Carte>
      ) : null}

      {vecues.length > 0 ? (
        <Carte>
          <Texte variante="surtitre">Journal</Texte>
          {liste(vecuesAffichees, (i) => (i.vecueLe ? dateLongue(i.vecueLe) : ''))}
          {vecues.length > vecuesAffichees.length ? (
            <Bouton
              libelle="Tout voir"
              ton="discret"
              onPress={() => setToutLeJournal(true)}
            />
          ) : null}
        </Carte>
      ) : null}

      {ajout ? (
        <FeuilleModale
          visible
          onFermer={() => setAjout(false)}
          titre="Une envie de sortie"
        >
          <FormulaireSortie onFermer={() => setAjout(false)} />
        </FeuilleModale>
      ) : null}
      {ouverte ? (
        <FicheSortie
          key={ouverte}
          id={ouverte}
          onFermer={() => setOuverte(undefined)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: espacements.md },
  liste: { marginTop: espacements.md, gap: espacements.md },
  souvenir: { fontStyle: 'italic' },
});
