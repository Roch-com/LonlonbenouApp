import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  ajouterJours,
  ENERGIES,
  ENVIES_INTIMES,
  FLUX,
  HUMEURS_CYCLE,
  INTENSITES,
  LONGUEUR_NOTE_SYMPTOME,
  quand,
  SYMPTOMES,
  type Intensite,
  type JourneeCycle,
  type OuvertureCycle,
  type Theme,
  type TypeSymptome,
} from '@lonlonbenu/shared';
import { Bouton, Carte, Champ, FeuilleModale, Puce, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, rayons } from '@/design/theme';
import { jourLocal } from '@/lib/temps';
import { useCycle } from '../stores/cycleStore';
import type { VuePorteuse } from '../api/cycle.api';

interface Props {
  coupleId: string;
  moiId: string;
  vue: VuePorteuse;
  lectureSeule?: boolean;
}

/**
 * Ce que la personne note d'une journée — aujourd'hui, ou un jour passé.
 *
 * Retoucher une pastille active la retire : rien ici n'est définitif, et une
 * erreur se répare avec le même geste qui l'a faite.
 */
export function CarnetDuJour({ coupleId, moiId, vue, lectureSeule }: Props) {
  const colors = useCouleurs();
  const noterJournee = useCycle((e) => e.noterJournee);
  const noterSymptome = useCycle((e) => e.noterSymptome);
  const retirerSymptome = useCycle((e) => e.retirerSymptome);

  const aujourdhui = jourLocal();
  const [jour, setJour] = useState(aujourdhui);
  const [enEdition, setEnEdition] = useState<TypeSymptome>();
  const [intensite, setIntensite] = useState<Intensite>(2);
  const [note, setNote] = useState('');
  const [enCours, setEnCours] = useState(false);

  const journee: JourneeCycle = vue.journees?.find((j) => j.date === jour) ?? {
    date: jour,
  };
  const duJour = vue.symptomes.filter((s) => s.date === jour);
  const existant = duJour.find((s) => s.type === enEdition);

  /** Remplace un champ, ou le retire s'il portait déjà cette valeur. */
  const basculer = <C extends Exclude<keyof JourneeCycle, 'date'>>(
    champ: C,
    valeur: JourneeCycle[C],
  ) => {
    if (enCours) return;
    setEnCours(true);
    void noterJournee(coupleId, moiId, {
      ...journee,
      [champ]: journee[champ] === valeur ? undefined : valeur,
    }).finally(() => setEnCours(false));
  };

  const ouvrir = (type: TypeSymptome) => {
    const deja = duJour.find((s) => s.type === type);
    setIntensite(deja?.intensite ?? 2);
    setNote(deja?.note ?? '');
    setEnEdition(type);
  };

  const actif = lectureSeule || enCours;
  // Seul le jour même part chez l'autre, et seulement ce qui lui est ouvert.
  const ouvert = (code: OuvertureCycle) => !!vue.ouvertures?.includes(code);
  const vus =
    jour === aujourdhui
      ? [
          ...(vue.niveau === 'complet' ? ['énergie', 'humeur'] : []),
          ...(ouvert('intimite') ? ['envie'] : []),
          ...(ouvert('symptomes') ? ['symptômes'] : []),
        ]
      : [];

  return (
    <Carte>
      <View style={styles.entete}>
        <Fleche
          icone="chevron-left"
          libelle="Jour précédent"
          couleur={colors.texte}
          onPress={() => setJour((j) => ajouterJours(j, -1))}
        />
        <View style={styles.titre}>
          <Texte variante="surtitre">Mon carnet</Texte>
          <Texte variante="titre">{majuscule(quand(jour, aujourdhui))}</Texte>
        </View>
        <Fleche
          icone="chevron-right"
          libelle="Jour suivant"
          couleur={jour >= aujourdhui ? colors.texteVoile : colors.texte}
          desactivee={jour >= aujourdhui}
          onPress={() => setJour((j) => ajouterJours(j, 1))}
        />
      </View>

      {/* Dit au moment où l'on note, pas dans un réglage oublié. */}
      <Texte variante="meta" style={styles.mention}>
        {vus.length > 0
          ? `Votre partenaire voit : ${vus.join(', ')}. Rien d’autre.`
          : 'Visible de vous seule.'}
      </Texte>

      <Groupe titre="Énergie">
        {ENERGIES.map((e) => (
          <Puce
            key={e.valeur}
            libelle={e.libelle}
            active={journee.energie === e.valeur}
            onPress={actif ? undefined : () => basculer('energie', e.valeur)}
          />
        ))}
      </Groupe>

      <Groupe titre="Humeur">
        {HUMEURS_CYCLE.map((h) => (
          <Puce
            key={h.code}
            libelle={h.libelle}
            active={journee.humeur === h.code}
            onPress={actif ? undefined : () => basculer('humeur', h.code)}
          />
        ))}
      </Groupe>

      <Groupe titre="Intimité">
        {ENVIES_INTIMES.map((e) => (
          <Puce
            key={e.code}
            libelle={e.libelle}
            active={journee.intimite === e.code}
            onPress={actif ? undefined : () => basculer('intimite', e.code)}
          />
        ))}
      </Groupe>

      <Groupe titre="Flux">
        {FLUX.map((f) => (
          <Puce
            key={f.valeur}
            libelle={f.libelle}
            active={journee.flux === f.valeur}
            onPress={actif ? undefined : () => basculer('flux', f.valeur)}
          />
        ))}
      </Groupe>

      {vue.desirEnfant ? (
        <Groupe titre="Test d’ovulation">
          <Puce
            libelle="Négatif"
            active={journee.testOvulation === 'negatif'}
            onPress={actif ? undefined : () => basculer('testOvulation', 'negatif')}
          />
          <Puce
            libelle="Positif"
            active={journee.testOvulation === 'positif'}
            onPress={actif ? undefined : () => basculer('testOvulation', 'positif')}
          />
        </Groupe>
      ) : null}

      <Groupe titre="Ce que je ressens">
        {SYMPTOMES.map((symptome) => {
          const note_ = duJour.find((s) => s.type === symptome.code);
          const force = INTENSITES.find((i) => i.valeur === note_?.intensite);
          return (
            <Puce
              key={symptome.code}
              libelle={
                force
                  ? `${symptome.libelle} · ${force.libelle.toLowerCase()}`
                  : symptome.libelle
              }
              emoji={symptome.emoji}
              active={!!note_}
              onPress={lectureSeule ? undefined : () => ouvrir(symptome.code)}
            />
          );
        })}
      </Groupe>

      <FeuilleModale
        visible={enEdition !== undefined}
        onFermer={() => setEnEdition(undefined)}
        titre={SYMPTOMES.find((s) => s.code === enEdition)?.libelle ?? ''}
        sousTitre={quand(jour, aujourdhui)}
      >
        <View style={styles.feuille}>
          <View style={styles.puces}>
            {INTENSITES.map((i) => (
              <Puce
                key={i.valeur}
                libelle={i.libelle}
                active={intensite === i.valeur}
                onPress={() => setIntensite(i.valeur)}
              />
            ))}
          </View>
          <Champ
            etiquette="Une note, si vous voulez"
            value={note}
            onChangeText={setNote}
            maxLength={LONGUEUR_NOTE_SYMPTOME}
            multiline
          />
          <Bouton
            libelle="Enregistrer"
            onPress={() => {
              if (!enEdition) return;
              void noterSymptome(coupleId, moiId, jour, enEdition, intensite, note);
              setEnEdition(undefined);
            }}
          />
          {existant ? (
            <Bouton
              libelle="Retirer"
              ton="discret"
              onPress={() => {
                void retirerSymptome(coupleId, moiId, existant.id);
                setEnEdition(undefined);
              }}
            />
          ) : null}
        </View>
      </FeuilleModale>
    </Carte>
  );
}

const majuscule = (texte: string) => texte.charAt(0).toUpperCase() + texte.slice(1);

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={styles.groupe}>
      <Texte variante="petit">{titre}</Texte>
      <View style={styles.puces}>{children}</View>
    </View>
  );
}

function Fleche({
  icone,
  libelle,
  couleur,
  desactivee,
  onPress,
}: {
  icone: 'chevron-left' | 'chevron-right';
  libelle: string;
  couleur: string;
  desactivee?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={libelle}
      disabled={desactivee}
      onPress={onPress}
      style={({ pressed }) => [styles.fleche, pressed && styles.pressee]}
    >
      <Feather name={icone} size={22} color={couleur} />
    </Pressable>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  entete: { flexDirection: 'row', alignItems: 'center' },
  titre: { flex: 1, alignItems: 'center' },
  fleche: {
    width: chrome.toucheMin,
    height: chrome.toucheMin,
    borderRadius: rayons.rond,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressee: { backgroundColor: colors.effleurement },
  groupe: { marginTop: espacements.lg, gap: espacements.xs },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
  mention: { marginTop: espacements.xs, textAlign: 'center' },
  feuille: { gap: espacements.md },
}));
