import type { ReactNode } from 'react';
import { View } from 'react-native';
import {
  LIBELLES_POSSIBILITE,
  type DetailsOuverts,
  type Theme,
  type VuePartenaire,
} from '@lonlonbenu/shared';
import { Carte, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements, polices, rayons } from '@/design/theme';
import { couleurDePhase } from './couleurDePhase';
import { fourchette, periodeCourte } from './datesLisibles';
import { roueDepuisDates } from './donneesRoue';
import { Jauge } from './Jauge';
import { RoueCycle } from './RoueCycle';

type VuePartagee = Extract<VuePartenaire, { partage: true }>;

interface Props {
  prenomAutre: string;
  vue: VuePartagee;
}

/**
 * Ce que voit le partenaire — et **uniquement** ce que le serveur a bien voulu
 * mettre en forme : la phase selon le niveau, puis chaque chose que la personne
 * concernée a ouverte. Ce qui n'est pas ouvert n'est jamais descendu jusqu'ici ;
 * ce composant ne peut donc pas le révéler par accident.
 *
 * Il ne signale pas non plus ce qui manque. « Rien noté » se lirait comme un
 * reproche, et « elle a refermé ses dates » serait une notification déguisée.
 */
export function VuePartenaireCycle({ prenomAutre, vue }: Props) {
  // `details` et `reperes` manquent dans un cache ou un serveur plus anciens.
  const phases = vue.niveau === 'discret' ? undefined : vue;
  const details = phases?.details;

  return (
    <View style={styles.section}>
      <Aujourdhui vue={vue} />
      {details?.dates ? <Dates dates={details.dates} /> : null}
      {details?.fertilite ? <Fertilite fertilite={details.fertilite} /> : null}
      {phases ? <Reperes vue={phases} /> : null}

      <Carte discrete>
        <Texte variante="petit">{vue.rappel}</Texte>
        {/* Toujours la même phrase, que tout soit ouvert ou rien. */}
        <Texte variante="meta" style={styles.espace}>
          Dates, fertilité, symptômes, envies : {prenomAutre} choisit ce qui
          s’affiche ici, depuis ses réglages.
        </Texte>
      </Carte>
    </View>
  );
}

function Aujourdhui({ vue }: { vue: VuePartagee }) {
  if (vue.niveau === 'discret') {
    return (
      <Carte>
        <Texte variante="surtitre">Ces jours-ci</Texte>
        <Texte variante="corps" style={styles.espace}>
          {vue.lecture}
        </Texte>
      </Carte>
    );
  }

  const { details } = vue;
  const ressenti = vue.niveau === 'complet' ? vue.ressenti : undefined;
  const lignes = [
    ...(ressenti?.energie ? [{ titre: 'Énergie', texte: ressenti.energie }] : []),
    ...(ressenti?.humeur ? [{ titre: 'Humeur', texte: ressenti.humeur }] : []),
    ...(details?.symptomes
      ? [
          {
            titre: 'Ressent',
            texte: details.symptomes
              .map((s) => `${s.libelle} · ${s.intensite.toLowerCase()}`)
              .join('\n'),
          },
        ]
      : []),
    ...(details?.intimite
      ? [{ titre: 'Intimité', texte: details.intimite.libelle }]
      : []),
  ];

  return (
    <Carte>
      {details?.dates ? (
        <RoueCycle cycle={roueDepuisDates(details.dates, vue.phase)} />
      ) : (
        <Phase vue={vue} />
      )}
      <Texte
        variante="corps"
        style={details?.dates ? styles.lectureCentree : styles.espace}
      >
        {vue.lecture}
      </Texte>

      {lignes.length > 0 ? (
        <View style={styles.duJour}>
          <Texte variante="surtitre">Noté aujourd’hui</Texte>
          {lignes.map(({ titre, texte }) => (
            <View key={titre} style={styles.ligne}>
              <Texte variante="petit" style={styles.etiquette}>
                {titre}
              </Texte>
              <Texte variante="corps" style={styles.valeur}>
                {texte}
              </Texte>
            </View>
          ))}
        </View>
      ) : null}
    </Carte>
  );
}

function Phase({ vue }: { vue: Exclude<VuePartagee, { niveau: 'discret' }> }) {
  const colors = useCouleurs();
  return (
    <>
      <Texte variante="surtitre">En ce moment</Texte>
      <View style={styles.phase}>
        <View
          style={[
            styles.pastille,
            { backgroundColor: couleurDePhase(vue.phase, colors) },
          ]}
        />
        <Texte variante="titre" style={styles.valeur}>
          {vue.libellePhase}
        </Texte>
      </View>
    </>
  );
}

function Dates({ dates }: { dates: NonNullable<DetailsOuverts['dates']> }) {
  const colors = useCouleurs();
  return (
    <Carte>
      <Texte variante="surtitre">Prochaines règles</Texte>
      <Texte variante="titre" style={styles.espace}>
        {majuscule(fourchette(dates.prochainesRegles))}
      </Texte>
      {dates.estimationDepassee ? (
        <Texte variante="petit" style={styles.espace}>
          Les dates estimées sont passées, ce qui est courant.
        </Texte>
      ) : null}
      <View style={styles.separateur} />
      <View style={styles.phases}>
        {dates.phases.map((p) => (
          <View key={p.debut} style={[styles.datee, p.enCours && styles.enCours]}>
            <View
              style={[
                styles.pastille,
                { backgroundColor: couleurDePhase(p.phase, colors) },
              ]}
            />
            <Texte
              variante="corps"
              style={[styles.valeur, p.enCours && styles.fort]}
            >
              {p.libelle}
            </Texte>
            <Texte variante="petit">{periodeCourte(p)}</Texte>
          </View>
        ))}
      </View>
    </Carte>
  );
}

function Fertilite({
  fertilite,
}: {
  fertilite: NonNullable<DetailsOuverts['fertilite']>;
}) {
  return (
    <Carte>
      <Texte variante="surtitre">Possibilité de grossesse aujourd’hui</Texte>
      <View style={styles.possibilite}>
        <Texte variante="titre">
          {LIBELLES_POSSIBILITE[fertilite.possibilite]}
        </Texte>
        <Jauge possibilite={fertilite.possibilite} />
      </View>
      <Texte variante="corps" style={styles.espace}>
        {fertilite.lecture}
      </Texte>
      <View style={styles.separateur} />
      <Texte variante="surtitre">
        {fertilite.position === 'apres'
          ? 'Prochaine période favorable'
          : 'Période favorable'}
      </Texte>
      <Texte variante="titre" style={styles.espace}>
        {majuscule(fourchette(fertilite.fenetre))}
      </Texte>
      <Texte variante="petit" style={styles.espace}>
        {fertilite.reserve}
      </Texte>
    </Carte>
  );
}

function Reperes({ vue }: { vue: Exclude<VuePartagee, { niveau: 'discret' }> }) {
  const reperes: VuePartageeReperes = vue.reperes;
  return (
    <Carte>
      {reperes ? (
        <>
          <Repere titre="Souvent, dans cette phase">
            <Texte variante="corps">{reperes.frequent}</Texte>
          </Repere>
          <Repere titre="À deux">
            <Texte variante="corps">{reperes.aDeux}</Texte>
          </Repere>
        </>
      ) : null}
      <Repere titre="Des gestes qui comptent">
        {vue.attentions.map((attention) => (
          <Texte key={attention} variante="corps">
            {attention}
          </Texte>
        ))}
      </Repere>
    </Carte>
  );
}

type VuePartageeReperes =
  Exclude<VuePartagee, { niveau: 'discret' }>['reperes'] | undefined;

function Repere({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={styles.repere}>
      <Texte variante="surtitre">{titre}</Texte>
      {children}
    </View>
  );
}

/**
 * Le résumé de l'accueil. Ni fertilité, ni envie, ni symptôme : cet écran se
 * regarde aussi par-dessus une épaule.
 */
export function ResumePartenaire({ prenomAutre, vue }: Props) {
  const dates = vue.niveau === 'discret' ? undefined : vue.details?.dates;
  return (
    <>
      {dates && vue.niveau !== 'discret' ? (
        <RoueCycle cycle={roueDepuisDates(dates, vue.phase)} taille={56} compacte />
      ) : null}
      <View style={styles.resume}>
        <Texte variante="surtitre">Le cycle de {prenomAutre}</Texte>
        {vue.niveau !== 'discret' ? (
          <Texte variante="corps">
            {vue.libellePhase}
            {dates ? ` · jour ${dates.jourDuCycle}` : ''}
          </Texte>
        ) : null}
        <Texte variante="petit">{vue.lecture}</Texte>
      </View>
    </>
  );
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

const styles = stylesDynamiques(({ colors }: Theme) => ({
  section: { gap: espacements.md },
  espace: { marginTop: espacements.xs },
  lectureCentree: { marginTop: espacements.md, textAlign: 'center' },
  phase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
    marginTop: espacements.xs,
  },
  pastille: { width: 12, height: 12, borderRadius: 6 },
  duJour: {
    marginTop: espacements.lg,
    padding: espacements.md,
    gap: espacements.sm,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
  },
  ligne: { flexDirection: 'row', alignItems: 'baseline', gap: espacements.sm },
  etiquette: { width: 72 },
  valeur: { flex: 1, minWidth: 0 },
  fort: { fontFamily: polices.corpsFort },
  separateur: {
    height: 1,
    backgroundColor: colors.bordure,
    marginVertical: espacements.md,
  },
  phases: { gap: espacements.xxs },
  datee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
    padding: espacements.sm,
    borderRadius: rayons.md,
  },
  enCours: { backgroundColor: colors.fondNuance },
  possibilite: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espacements.md,
    marginTop: espacements.xs,
  },
  repere: { gap: espacements.xs, paddingVertical: espacements.xs },
  resume: { flex: 1, minWidth: 0, gap: espacements.xxs },
}));
