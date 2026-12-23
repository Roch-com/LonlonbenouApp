import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  historiqueDesCycles,
  tendancesDesSymptomes,
  type CyclePasse,
  type Theme,
} from '@lonlonbenu/shared';
import { Bouton, Carte, ChampDate, FeuilleModale, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, rayons } from '@/design/theme';
import { dateLongue } from '@/lib/temps';
import { useCycle } from '../stores/cycleStore';
import type { VuePorteuse } from '../api/cycle.api';

interface Props {
  coupleId: string;
  moiId: string;
  vue: VuePorteuse;
  lectureSeule?: boolean;
}

/** Les cycles passés, leurs durées, et ce qui revient de l'un à l'autre. */
export function HistoriqueCycle({ coupleId, moiId, vue, lectureSeule }: Props) {
  const colors = useCouleurs();
  const modifierRegles = useCycle((e) => e.modifierRegles);
  const supprimerRegles = useCycle((e) => e.supprimerRegles);
  const erreur = useCycle((e) => e.erreur);

  const cycles = useMemo(() => historiqueDesCycles(vue.regles), [vue.regles]);
  const tendances = useMemo(
    () => tendancesDesSymptomes(vue.symptomes, vue.regles, vue.dureeDeclaree),
    [vue.symptomes, vue.regles, vue.dureeDeclaree],
  );

  const [choisi, setChoisi] = useState<CyclePasse>();
  const [debut, setDebut] = useState('');
  const [fin, setFin] = useState('');
  const [enCours, setEnCours] = useState(false);

  const ouvrir = (cycle: CyclePasse) => {
    setChoisi(cycle);
    setDebut(cycle.debutLe);
    setFin(cycle.finLe ?? '');
  };

  /** La feuille ne se ferme que si l'écriture a abouti : la saisie reste. */
  const executer = async (operation: () => Promise<boolean>) => {
    setEnCours(true);
    if (await operation()) setChoisi(undefined);
    setEnCours(false);
  };

  // Échelle des barres : le cycle le plus long affiché occupe toute la largeur.
  const plusLong = Math.max(
    1,
    ...cycles.map((c) => (c.ecarte ? 0 : (c.dureeCycle ?? 0))),
  );

  return (
    <>
      <Carte>
        <Texte variante="surtitre">Mes cycles</Texte>
        {cycles.length === 0 ? (
          <Texte variante="corpsDoux" style={styles.espace}>
            Vos cycles apparaîtront ici au fil de vos saisies.
          </Texte>
        ) : null}

        {cycles.map((cycle) => (
          <Pressable
            key={cycle.id}
            accessibilityRole="button"
            accessibilityHint={lectureSeule ? undefined : 'Corriger ces dates'}
            disabled={lectureSeule}
            onPress={() => ouvrir(cycle)}
            style={({ pressed }) => [styles.ligne, pressed && styles.pressee]}
          >
            <View style={styles.ligneTexte}>
              <Texte variante="corps">{dateLongue(cycle.debutLe)}</Texte>
              {cycle.dureeCycle && !cycle.ecarte ? (
                <View
                  style={[
                    styles.barre,
                    { width: `${(cycle.dureeCycle / plusLong) * 100}%` },
                  ]}
                >
                  <View
                    style={[
                      styles.barreRegles,
                      {
                        width: `${((cycle.dureeRegles ?? 0) / cycle.dureeCycle) * 100}%`,
                      },
                    ]}
                  />
                </View>
              ) : null}
              <Texte variante="meta">{resume(cycle)}</Texte>
            </View>
            {!lectureSeule ? (
              <Feather name="edit-2" size={16} color={colors.texteDoux} />
            ) : null}
          </Pressable>
        ))}
      </Carte>

      <Carte>
        <Texte variante="surtitre">Ce qui revient</Texte>
        {tendances.length === 0 ? (
          <Texte variante="corpsDoux" style={styles.espace}>
            Un même ressenti noté sur au moins deux cycles apparaîtra ici.
          </Texte>
        ) : (
          <View style={styles.tendances}>
            {tendances.map((t) => (
              <Texte key={t.type} variante="corps">
                {t.lecture}
              </Texte>
            ))}
            <Texte variante="meta">
              Un relevé de vos notes, pas une explication. Il peut servir de point
              de départ avec un·e professionnel·le de santé.
            </Texte>
          </View>
        )}
      </Carte>

      <FeuilleModale
        visible={choisi !== undefined}
        onFermer={() => setChoisi(undefined)}
        titre="Corriger ces dates"
      >
        <View style={styles.feuille}>
          <ChampDate
            etiquette="Premier jour"
            valeur={debut}
            onChanger={setDebut}
            maximum={new Date()}
          />
          <ChampDate
            etiquette="Dernier jour"
            valeur={fin}
            onChanger={setFin}
            placeholder="Non renseigné"
            maximum={new Date()}
          />
          {erreur ? (
            <Texte variante="petit" style={styles.erreur}>
              {erreur}
            </Texte>
          ) : null}
          <Bouton
            libelle="Enregistrer"
            enCours={enCours}
            onPress={() =>
              void executer(() =>
                modifierRegles(
                  coupleId,
                  moiId,
                  choisi!.id,
                  debut,
                  fin || undefined,
                ),
              )
            }
          />
          {fin ? (
            <Bouton
              libelle="Effacer le dernier jour"
              ton="secondaire"
              disabled={enCours}
              onPress={() => setFin('')}
            />
          ) : null}
          <Bouton
            libelle="Supprimer cette entrée"
            ton="discret"
            disabled={enCours}
            onPress={() =>
              void executer(() => supprimerRegles(coupleId, moiId, choisi!.id))
            }
          />
        </View>
      </FeuilleModale>
    </>
  );
}

function resume(cycle: CyclePasse): string {
  const morceaux = [
    cycle.dureeCycle === undefined
      ? 'Cycle en cours'
      : cycle.ecarte
        ? `${cycle.dureeCycle} jours · hors du calcul`
        : `Cycle de ${cycle.dureeCycle} jours`,
    cycle.dureeRegles
      ? `règles ${cycle.dureeRegles} jour${cycle.dureeRegles > 1 ? 's' : ''}`
      : undefined,
  ];
  return morceaux.filter(Boolean).join(' · ');
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  espace: { marginTop: espacements.xs },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.md,
    minHeight: chrome.toucheMin,
    paddingVertical: espacements.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.bordure,
  },
  pressee: { backgroundColor: colors.effleurement },
  ligneTexte: { flex: 1, minWidth: 0, gap: espacements.xxs },
  barre: {
    height: 6,
    borderRadius: rayons.rond,
    overflow: 'hidden',
    backgroundColor: colors.phaseFolliculaire,
  },
  barreRegles: { height: '100%', backgroundColor: colors.phaseMenstruelle },
  tendances: { marginTop: espacements.sm, gap: espacements.sm },
  feuille: { gap: espacements.md },
  erreur: { color: colors.tendresse },
}));
