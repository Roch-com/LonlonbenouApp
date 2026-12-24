import { View } from 'react-native';
import type { AnneeJournal, EntreeJournal, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { EtatVide, Jeton, Texte } from '@/components/ui';
import { espacements, polices } from '@/design/theme';

interface Props {
  annees: readonly AnneeJournal[];
}

/**
 * Pôle ⑤ — la frise du journal (§8.17).
 *
 * ## Ce qu’elle n’affiche pas
 *
 * Qui a fait quoi. Le modèle ne le fournit pas, et c’est délibéré : agrégés
 * dans une frise, ces noms deviendraient un décompte, et un décompte devient
 * une comparaison.
 *
 * ## Et quand elle est vide
 *
 * Elle le dit sans le reprocher. Un journal de synthèse est vide au début —
 * c’est normal, pas un manque.
 */
export function Frise({ annees }: Props) {
  if (annees.length === 0) {
    return (
      <EtatVide icone="book-open" ton="or">
        Votre frise se remplira d’elle-même : un projet mené au bout, un axe
        refermé, une sortie vécue, un souvenir ajouté. Rien à faire de plus qu’à
        vivre.
      </EtatVide>
    );
  }

  return (
    <View style={styles.pile}>
      {annees.map((annee) => (
        <View key={annee.annee}>
          <Texte variante="titre" style={styles.titreAnnee}>
            {annee.annee}
          </Texte>
          {annee.entrees.map((entree, rang) => (
            <LigneFrise
              key={entree.id}
              entree={entree}
              derniere={rang === annee.entrees.length - 1}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Un fil relie les entrées : c'est une histoire, pas une pile de fiches. */
function LigneFrise({
  entree,
  derniere,
}: {
  entree: EntreeJournal;
  derniere: boolean;
}) {
  return (
    <View style={styles.ligne}>
      <View style={styles.rail}>
        <Jeton emoji={entree.emoji} />
        {derniere ? null : <View style={styles.fil} />}
      </View>
      <View style={styles.texte}>
        <Texte variante="corps" style={styles.titre}>
          {entree.titre}
        </Texte>
        {entree.detail ? <Texte variante="petit">{entree.detail}</Texte> : null}
        <Texte variante="meta">{jourLisible(entree.jour)}</Texte>
      </View>
    </View>
  );
}

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

/**
 * « 2026-04-02 » devient « 2 avril ».
 *
 * L’année est déjà portée par le groupe : la répéter sur chaque ligne
 * alourdirait la frise sans rien ajouter. Une date illisible se rend telle
 * quelle plutôt que de faire échouer l’affichage.
 */
function jourLisible(jour: string): string {
  const [, mois, quantieme] = jour.split('-');
  const index = Number(mois) - 1;
  if (!MOIS[index] || !quantieme) return jour;
  return `${Number(quantieme)} ${MOIS[index]}`;
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  pile: { gap: espacements.lg },
  titreAnnee: { marginBottom: espacements.sm },
  ligne: { flexDirection: 'row', gap: espacements.md },
  rail: { alignItems: 'center' },
  fil: { flex: 1, width: 2, backgroundColor: colors.fondNuance },
  texte: { flex: 1, minWidth: 0, gap: 2, paddingBottom: espacements.lg },
  titre: { fontFamily: polices.corpsMoyen },
}));
