import { useState } from 'react';
import { View } from 'react-native';
import {
  AVERTISSEMENT_MEDICAL,
  DUREE_REGLES_MAX,
  joursEntre,
  lectureFertilite,
  quand,
  type EtatCycle,
  type Theme,
} from '@lonlonbenu/shared';
import { Bouton, Carte, ChampDate, Segments, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { jourLocal } from '@/lib/temps';
import { useCycle } from '../stores/cycleStore';
import type { VuePorteuse as VuePorteuseServeur } from '../api/cycle.api';
import { CalendrierCycle } from './CalendrierCycle';
import { CarnetDuJour } from './CarnetDuJour';
import { HistoriqueCycle } from './HistoriqueCycle';
import { PhasesDuCycle } from './PhasesDuCycle';
import { ReglagesCycle } from './ReglagesCycle';
import { RoueCycle } from './RoueCycle';

interface Props {
  coupleId: string;
  moiId: string;
  vue: VuePorteuseServeur;
  lectureSeule?: boolean;
}

const ONGLETS = [
  { cle: 'jour', libelle: 'Aujourd’hui' },
  { cle: 'calendrier', libelle: 'Calendrier' },
  { cle: 'historique', libelle: 'Historique' },
  { cle: 'reglages', libelle: 'Réglages' },
] as const;
type Onglet = (typeof ONGLETS)[number]['cle'];

/**
 * Vue de la personne concernée. Les données viennent du serveur — y compris
 * l'état du cycle, calculé là-bas — et chaque écriture y retourne avant
 * d'être affichée.
 */
export function VuePorteuse(props: Props) {
  const { vue } = props;
  const [onglet, setOnglet] = useState<Onglet>('jour');

  return (
    <View style={styles.section}>
      <Segments
        etiquette="Sections du carnet"
        segments={ONGLETS}
        actif={onglet}
        onChanger={setOnglet}
      />

      {onglet === 'jour' ? (
        <>
          {vue.etat ? <EtatDuJour etat={vue.etat} /> : null}
          <SaisieRegles {...props} />
          {vue.etat ? <PhasesDuCycle etat={vue.etat} /> : null}
          {vue.etat && vue.desirEnfant ? <Fertilite etat={vue.etat} /> : null}
          <CarnetDuJour {...props} />
        </>
      ) : null}
      {onglet === 'calendrier' ? <CalendrierCycle vue={vue} /> : null}
      {onglet === 'historique' ? <HistoriqueCycle {...props} /> : null}
      {onglet === 'reglages' ? <ReglagesCycle {...props} /> : null}

      <Carte discrete>
        <Texte variante="petit">{AVERTISSEMENT_MEDICAL}</Texte>
      </Carte>
    </View>
  );
}

/** « entre le 3 et le 9 janvier », ou les deux mois s'ils diffèrent. */
function fourchette({ debut, fin }: { debut: string; fin: string }): string {
  const lire = (jour: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', options);
  const complet = { day: 'numeric', month: 'long' } as const;
  const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
  return `entre le ${lire(debut, memeMois ? { day: 'numeric' } : complet)} et le ${lire(fin, complet)}`;
}

function EtatDuJour({ etat }: { etat: EtatCycle }) {
  const { estimations } = etat;

  return (
    <Carte>
      <RoueCycle etat={etat} />
      <View style={styles.prevision}>
        <Texte variante="surtitre">Prochaines règles</Texte>
        <Texte variante="titre" style={styles.centre}>
          {etat.prochainesReglesEntre
            ? fourchette(etat.prochainesReglesEntre)
            : quand(etat.prochainesReglesLe, jourLocal())}
        </Texte>
        <Texte variante="petit" style={styles.centre}>
          {estimations.irregulier
            ? `Vos cycles vont de ${estimations.dureeMin} à ${estimations.dureeMax} jours : une fourchette est plus juste qu’une date.`
            : estimations.fiable
              ? `Cycle estimé à ${estimations.dureeCycle} jours.`
              : 'Un premier repère, qui s’affinera à chaque cycle saisi.'}
        </Texte>
        {etat.cycleInhabituellementLong ? (
          <Texte variante="petit" style={styles.long}>
            Ce cycle dure plus longtemps que d’habitude. Cela peut arriver pour bien
            des raisons, et l’application n’en tire aucune conclusion. Si cela vous
            questionne, un·e professionnel·le de santé pourra vous répondre.
          </Texte>
        ) : null}
      </View>
    </Carte>
  );
}

function Fertilite({ etat }: { etat: EtatCycle }) {
  const lecture = lectureFertilite(
    etat.debutDernieresRegles,
    etat.estimations,
    jourLocal(),
    etat.ovulationParTest ? etat.ovulationLe : undefined,
  );

  return (
    <Carte>
      <Texte variante="surtitre">Fenêtre fertile estimée</Texte>
      <Texte variante="titre" style={styles.espace}>
        {fourchette(lecture.fenetre)}
      </Texte>
      <Texte variante="corps" style={styles.espace}>
        {lecture.lecture}
      </Texte>
      <Texte variante="petit" style={styles.espace}>
        Ovulation estimée : {quand(lecture.fenetre.ovulation, jourLocal())}
        {etat.ovulationParTest ? ', d’après votre test positif' : ''}.
        {lecture.fenetre.elargie
          ? ' La fenêtre est élargie parce que vos cycles varient.'
          : ''}
      </Texte>
      <Texte variante="meta" style={styles.espace}>
        {lecture.reserve}
      </Texte>
    </Carte>
  );
}

/**
 * Le geste le plus fréquent du module, donc un seul bouton : dire que les
 * règles commencent, ou qu'elles se terminent.
 */
function SaisieRegles({ coupleId, moiId, vue, lectureSeule }: Props) {
  const enregistrerRegles = useCycle((e) => e.enregistrerRegles);
  const aujourdhui = jourLocal();
  const [jour, setJour] = useState(aujourdhui);
  const [enCours, setEnCours] = useState(false);

  if (lectureSeule) return null;

  const derniere = vue.regles[0];
  // Au-delà de la durée maximale, proposer de clore n'aurait plus de sens.
  const ouverte =
    derniere &&
    !derniere.finLe &&
    joursEntre(derniere.debutLe, aujourdhui) < DUREE_REGLES_MAX
      ? derniere
      : undefined;

  const enregistrer = async () => {
    setEnCours(true);
    const ok = ouverte
      ? await enregistrerRegles(coupleId, moiId, ouverte.debutLe, jour)
      : await enregistrerRegles(coupleId, moiId, jour);
    if (ok) setJour(aujourdhui);
    setEnCours(false);
  };

  return (
    <Carte>
      <Texte variante="surtitre">Mes règles</Texte>
      <Texte variante="corpsDoux" style={styles.espace}>
        {ouverte
          ? `Premier jour : ${quand(ouverte.debutLe, aujourdhui)}. Notez leur dernier jour quand elles se terminent.`
          : vue.regles.length === 0
            ? 'Indiquez le premier jour de vos dernières règles. Rien n’est calculé avant.'
            : 'Quand elles reviennent, notez leur premier jour.'}
      </Texte>
      <View style={styles.champs}>
        <ChampDate
          etiquette={ouverte ? 'Dernier jour' : 'Premier jour'}
          valeur={jour}
          onChanger={setJour}
          {...(ouverte ? { minimum: new Date(`${ouverte.debutLe}T12:00:00`) } : {})}
          maximum={new Date()}
        />
        <Bouton
          libelle={ouverte ? 'Elles se sont terminées' : 'Elles ont commencé'}
          enCours={enCours}
          onPress={() => void enregistrer()}
        />
      </View>
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  section: { gap: espacements.md },
  prevision: {
    marginTop: espacements.lg,
    gap: espacements.xxs,
    alignItems: 'center',
  },
  centre: { textAlign: 'center' },
  long: {
    marginTop: espacements.sm,
    color: colors.tendresse,
    textAlign: 'center',
  },
  espace: { marginTop: espacements.xs },
  champs: { gap: espacements.sm, marginTop: espacements.md },
}));
