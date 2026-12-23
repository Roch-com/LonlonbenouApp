import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  calendrierDuCarnet,
  grilleDuMois,
  INITIALES_JOURS,
  NOMS_MOIS,
  type JourDuCarnet,
  type Theme,
} from '@lonlonbenu/shared';
import { Carte, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, rayons } from '@/design/theme';
import { dateLongue, jourLocal } from '@/lib/temps';
import type { VuePorteuse } from '../api/cycle.api';

/**
 * Le calendrier du carnet. Plein = saisi, contour = estimé.
 *
 * La différence se lit à la forme et pas seulement à la teinte : une prévision
 * qu'on prendrait pour un fait est exactement ce que ce module doit éviter.
 */
export function CalendrierCycle({ vue }: { vue: VuePorteuse }) {
  const colors = useCouleurs();
  const aujourdhui = jourLocal();
  const [curseur, setCurseur] = useState(() => ({
    annee: Number(aujourdhui.slice(0, 4)),
    mois: Number(aujourdhui.slice(5, 7)),
  }));

  // Un cache d'une version antérieure n'a pas la fourchette : on n'affiche
  // alors que ce qui a été saisi, jusqu'à la prochaine lecture.
  const etat = vue.etat?.prochainesReglesEntre ? vue.etat : undefined;
  const jours = useMemo(
    () => calendrierDuCarnet(vue.regles, etat, vue.desirEnfant),
    [vue.regles, etat, vue.desirEnfant],
  );
  const semaines = useMemo(
    () => grilleDuMois(curseur.annee, curseur.mois, []),
    [curseur],
  );

  const decaler = (pas: number) =>
    setCurseur(({ annee, mois }) => {
      const total = annee * 12 + (mois - 1) + pas;
      return { annee: Math.floor(total / 12), mois: (total % 12) + 1 };
    });

  return (
    <Carte>
      <View style={styles.entete}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mois précédent"
          onPress={() => decaler(-1)}
          style={styles.fleche}
        >
          <Feather name="chevron-left" size={22} color={colors.texte} />
        </Pressable>
        <Texte variante="titre" style={styles.mois}>
          {NOMS_MOIS[curseur.mois - 1]} {curseur.annee}
        </Texte>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mois suivant"
          onPress={() => decaler(1)}
          style={styles.fleche}
        >
          <Feather name="chevron-right" size={22} color={colors.texte} />
        </Pressable>
      </View>

      <View style={styles.semaine}>
        {INITIALES_JOURS.map((initiale, i) => (
          <Texte key={i} variante="meta" style={styles.initiale}>
            {initiale}
          </Texte>
        ))}
      </View>

      {semaines.map((semaine) => (
        <View key={semaine.jours[0]!.jour} style={styles.semaine}>
          {semaine.jours.map(({ jour, duMois }) => {
            const marque = jours[jour] ?? {};
            return (
              <View
                key={jour}
                accessible
                accessibilityLabel={`${dateLongue(jour)}${lecture(marque)}`}
                style={[styles.case_, !duMois && styles.horsMois]}
              >
                <View
                  style={[
                    styles.rond,
                    marque.fertile && styles.fertile,
                    marque.reglesPossibles && styles.possible,
                    marque.reglesPrevues && styles.prevu,
                    marque.regles && styles.saisi,
                  ]}
                >
                  <Texte
                    variante="petit"
                    style={[
                      jour === aujourdhui && styles.aujourdhui,
                      marque.regles && styles.texteSaisi,
                    ]}
                  >
                    {Number(jour.slice(8))}
                  </Texte>
                </View>
                <View
                  style={[styles.point, marque.ovulation && styles.ovulation]}
                />
              </View>
            );
          })}
        </View>
      ))}

      <View style={styles.legende}>
        <Legende style={styles.saisi} libelle="Règles saisies" />
        <Legende style={styles.prevu} libelle="Estimées" />
        <Legende style={styles.possible} libelle="Possibles" />
        {vue.desirEnfant ? (
          <>
            <Legende style={styles.fertile} libelle="Fenêtre fertile estimée" />
            <Legende style={styles.ovulation} libelle="Ovulation estimée" />
          </>
        ) : null}
      </View>
    </Carte>
  );
}

function Legende({ style, libelle }: { style: object; libelle: string }) {
  return (
    <View style={styles.item}>
      <View style={[styles.echantillon, style]} />
      <Texte variante="meta">{libelle}</Texte>
    </View>
  );
}

function lecture(marque: JourDuCarnet): string {
  const mots = [
    marque.regles
      ? 'règles saisies'
      : marque.reglesPrevues
        ? 'règles estimées'
        : marque.reglesPossibles
          ? 'règles possibles'
          : undefined,
    marque.ovulation
      ? 'ovulation estimée'
      : marque.fertile
        ? 'fenêtre fertile estimée'
        : undefined,
  ].filter(Boolean);
  return mots.length ? `, ${mots.join(', ')}` : '';
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  entete: { flexDirection: 'row', alignItems: 'center' },
  fleche: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mois: { flex: 1, textAlign: 'center', textTransform: 'capitalize' },
  semaine: { flexDirection: 'row', marginTop: espacements.xs },
  initiale: { flex: 1, textAlign: 'center' },
  case_: { flex: 1, alignItems: 'center', gap: 2 },
  horsMois: { opacity: 0.35 },
  rond: {
    width: 36,
    height: 36,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fertile: { backgroundColor: colors.effleurement },
  possible: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.phaseSpm,
  },
  prevu: {
    borderWidth: 2,
    borderStyle: 'solid',
    borderColor: colors.phaseMenstruelle,
  },
  saisi: { backgroundColor: colors.phaseMenstruelle, borderWidth: 0 },
  texteSaisi: { color: colors.texteInverse },
  aujourdhui: { textDecorationLine: 'underline', color: colors.texte },
  point: { width: 6, height: 6, borderRadius: 3 },
  ovulation: { backgroundColor: colors.phaseOvulatoire },
  legende: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: espacements.md,
    rowGap: espacements.xs,
    marginTop: espacements.lg,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: espacements.xs },
  echantillon: { width: 14, height: 14, borderRadius: 7 },
}));
