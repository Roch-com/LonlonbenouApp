import { View } from 'react-native';
import {
  definitionPhase,
  LIBELLES_POSSIBILITE,
  phasesDatees,
  possibiliteLe,
  type CodePhase,
  type EtatCycle,
  type Possibilite,
  type Theme,
} from '@lonlonbenu/shared';
import { Carte, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements, polices, rayons } from '@/design/theme';
import { jourLocal } from '@/lib/temps';
import { couleurDePhase } from './couleurDePhase';

/** Ce qui se passe, en une phrase et sans vocabulaire médical. */
const EXPLICATIONS: Record<CodePhase, string> = {
  menstruelle: 'Le cycle commence avec le premier jour des règles.',
  folliculaire:
    'Le corps prépare un ovule. La fenêtre fertile s’ouvre avant sa fin.',
  ovulatoire: 'L’ovule est libéré : c’est le moment le plus fertile.',
  luteale: 'L’ovulation est passée, le corps attend la suite.',
  spm: 'Les derniers jours avant les prochaines règles.',
};

const NIVEAUX: Record<Possibilite, number> = { faible: 1, moyenne: 2, elevee: 3 };

function jourCourt(jour: string): string {
  return new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

/**
 * Les phases du cycle en cours, nommées, datées, avec la possibilité d'être
 * enceinte. **Réservé à la personne concernée** : jamais monté dans la vue du
 * partenaire.
 */
export function PhasesDuCycle({ etat }: { etat: EtatCycle }) {
  const colors = useCouleurs();
  const aujourdhui = possibiliteLe(jourLocal(), etat);

  return (
    <Carte>
      <Texte variante="surtitre">Possibilité de grossesse aujourd’hui</Texte>
      <View style={styles.duJour}>
        <Texte variante="titre">{LIBELLES_POSSIBILITE[aujourdhui]}</Texte>
        <Jauge possibilite={aujourdhui} />
      </View>
      <Texte variante="petit">
        Une estimation : même « faible », elle n’est pas nulle.
      </Texte>

      <View style={styles.separateur} />

      <Texte variante="surtitre">Les phases de votre cycle</Texte>
      <View style={styles.phases}>
        {phasesDatees(etat).map((p) => (
          <View key={p.phase} style={[styles.phase, p.enCours && styles.enCours]}>
            <View
              style={[
                styles.trait,
                { backgroundColor: couleurDePhase(p.phase, colors) },
              ]}
            />
            <View style={styles.textes}>
              <View style={styles.titre}>
                <Texte variante="corps" style={styles.nom}>
                  {definitionPhase(p.phase).libelle}
                </Texte>
                {p.enCours ? (
                  <Texte variante="meta" style={styles.marque}>
                    En ce moment
                  </Texte>
                ) : null}
              </View>
              <Texte variante="petit">
                {p.debut === p.fin
                  ? `Le ${jourCourt(p.debut)}`
                  : `Du ${jourCourt(p.debut)} au ${jourCourt(p.fin)}`}
              </Texte>
              {p.enCours ? (
                <Texte variante="petit">{EXPLICATIONS[p.phase]}</Texte>
              ) : null}
              <View style={styles.possibilite}>
                <Jauge possibilite={p.possibilite} />
                <Texte variante="meta">
                  Grossesse : possibilité{' '}
                  {p.possibilite === 'faible' ? '' : 'jusqu’à '}
                  {LIBELLES_POSSIBILITE[p.possibilite].toLowerCase()}
                </Texte>
              </View>
            </View>
          </View>
        ))}
      </View>
    </Carte>
  );
}

/** Trois crans : le niveau se lit sans dépendre de la couleur. */
function Jauge({ possibilite }: { possibilite: Possibilite }) {
  return (
    <View style={styles.jauge} accessible={false}>
      {[1, 2, 3].map((cran) => (
        <View
          key={cran}
          style={[styles.cran, cran <= NIVEAUX[possibilite] && styles.cranPlein]}
        />
      ))}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  duJour: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espacements.md,
    marginVertical: espacements.xs,
  },
  separateur: {
    height: 1,
    backgroundColor: colors.bordure,
    marginVertical: espacements.lg,
  },
  phases: { marginTop: espacements.sm, gap: espacements.xs },
  phase: {
    flexDirection: 'row',
    gap: espacements.sm,
    padding: espacements.sm,
    borderRadius: rayons.md,
  },
  enCours: { backgroundColor: colors.fondNuance },
  trait: { width: 5, borderRadius: rayons.rond },
  textes: { flex: 1, minWidth: 0, gap: 2 },
  titre: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: espacements.xs,
  },
  nom: { fontFamily: polices.corpsFort },
  marque: { color: colors.accentFonce, fontFamily: polices.corpsFort },
  possibilite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xs,
    marginTop: espacements.xxs,
  },
  jauge: { flexDirection: 'row', gap: 3 },
  cran: {
    width: 14,
    height: 6,
    borderRadius: rayons.rond,
    backgroundColor: colors.bordureNette,
  },
  cranPlein: { backgroundColor: colors.tendresse },
}));
