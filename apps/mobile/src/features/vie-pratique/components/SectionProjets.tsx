import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  definitionCategorieProjet,
  projetsTermines,
  trierProjets,
} from '@lonlonbenu/shared';
import { BoutonAjout } from '@/components/chrome';
import { Bouton, Carte, EtatVide, FeuilleModale, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { dateLongue } from '@/lib/temps';
import { useViePratique } from '../stores/viePratiqueStore';
import { CarteProjet } from './CarteProjet';
import { Entree } from './Entree';
import { FicheProjet } from './FicheProjet';
import { FormulaireProjet } from './FormulaireProjet';

/** Pôle ③ — Projets de couple (§8.10). */
export function SectionProjets() {
  const projets = useViePratique((e) => e.projets);
  const [ajout, setAjout] = useState(false);
  const [ouvert, setOuvert] = useState<string>();

  const maintenant = new Date().toISOString();
  const enCours = trierProjets(
    projets.filter((p) => !p.archiveLe),
    maintenant,
  );
  const termines = projetsTermines(projets);

  return (
    <View style={styles.section}>
      <BoutonAjout libelle="Ajouter un projet" onPress={() => setAjout(true)} />

      {enCours.length === 0 ? (
        <>
          <EtatVide icone="flag">
            Un voyage, un chantier, une envie : lancez un projet.
          </EtatVide>
          <Bouton
            libelle="Ajouter un projet"
            ton="secondaire"
            onPress={() => setAjout(true)}
          />
        </>
      ) : (
        enCours.map((projet) => (
          <CarteProjet
            key={projet.id}
            projet={projet}
            maintenant={maintenant}
            onOuvrir={() => setOuvert(projet.id)}
          />
        ))
      )}

      {termines.length > 0 ? (
        <Carte discrete>
          <Texte variante="surtitre">Terminés</Texte>
          <View style={styles.liste}>
            {termines.map((projet) => (
              <Entree
                key={projet.id}
                {...(projet.categorie
                  ? { emoji: definitionCategorieProjet(projet.categorie).emoji }
                  : { icone: 'flag' as const })}
                titre={projet.titre}
                detail={dateLongue(projet.archiveLe!)}
                onOuvrir={() => setOuvert(projet.id)}
              />
            ))}
          </View>
        </Carte>
      ) : null}

      {ajout ? (
        <FeuilleModale
          visible
          onFermer={() => setAjout(false)}
          titre="Nouveau projet"
        >
          <FormulaireProjet onFermer={() => setAjout(false)} />
        </FeuilleModale>
      ) : null}
      {ouvert ? (
        <FicheProjet
          key={ouvert}
          id={ouvert}
          onFermer={() => setOuvert(undefined)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: espacements.md },
  liste: { marginTop: espacements.md, gap: espacements.md },
});
