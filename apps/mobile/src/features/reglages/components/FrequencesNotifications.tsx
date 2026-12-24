import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  categoriesReglables,
  FREQUENCES,
  type DefinitionCategorie,
  type Theme,
} from '@lonlonbenu/shared';
import { ChampDate, FeuilleModale, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements, rayons } from '@/design/theme';
import { useNotifications, usePreferencesDe } from '../stores/notificationsStore';
import { useMoi } from '../stores/sessionStore';
import { GroupeReglages, LigneReglage } from './LigneReglage';

/** Une ligne par rubrique ; le choix s'ouvre dans une feuille. */
export function FrequencesNotifications() {
  const colors = useCouleurs();
  const moi = useMoi();
  const { parCategorie, heureRecapitulatif } = usePreferencesDe(moi.id);
  const definirFrequence = useNotifications((e) => e.definirFrequence);
  const definirHeure = useNotifications((e) => e.definirHeureRecapitulatif);

  const [ouverte, setOuverte] = useState(false);
  // Gardée pendant la fermeture : la feuille ne doit pas se vider en glissant.
  const [choisie, setChoisie] = useState<DefinitionCategorie>();

  const rubriques = categoriesReglables();
  const quotidienne = rubriques.some((c) => parCategorie[c.code] === 'quotidienne');

  return (
    <GroupeReglages titre="Par rubrique">
      {rubriques.map((categorie) => (
        <LigneReglage
          key={categorie.code}
          libelle={categorie.libelle}
          detail={
            FREQUENCES.find((f) => f.code === parCategorie[categorie.code])
              ?.libelle ?? ''
          }
          onPress={() => {
            setChoisie(categorie);
            setOuverte(true);
          }}
        />
      ))}

      {quotidienne ? (
        <View style={styles.heure}>
          <ChampDate
            etiquette="Heure du récapitulatif quotidien"
            valeur={heureRecapitulatif}
            onChanger={(heure) => definirHeure(moi.id, heure)}
            mode="heure"
          />
        </View>
      ) : null}

      <Texte variante="meta" style={styles.mention}>
        Les SOS et les changements de partage vous sont toujours annoncés.
      </Texte>

      <FeuilleModale
        visible={ouverte}
        onFermer={() => setOuverte(false)}
        {...(choisie ? { titre: choisie.libelle, sousTitre: choisie.detail } : {})}
      >
        {choisie ? (
          <View accessibilityRole="radiogroup">
            {FREQUENCES.map((frequence) => {
              const active = parCategorie[choisie.code] === frequence.code;
              return (
                <Pressable
                  key={frequence.code}
                  onPress={() => {
                    definirFrequence(moi.id, choisie.code, frequence.code);
                    setOuverte(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={`${frequence.libelle}. ${frequence.detail}`}
                  style={({ pressed }) => [styles.choix, pressed && styles.pressee]}
                >
                  <View style={styles.textes}>
                    <Texte variante="corps">{frequence.libelle}</Texte>
                    <Texte variante="meta">{frequence.detail}</Texte>
                  </View>
                  {active ? (
                    <Feather name="check" size={20} color={colors.accent} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </FeuilleModale>
    </GroupeReglages>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  heure: {
    flexDirection: 'row',
    marginTop: espacements.sm,
    paddingHorizontal: espacements.xs,
  },
  mention: { marginTop: espacements.sm, paddingHorizontal: espacements.xs },
  choix: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.md,
    minHeight: 56,
    paddingVertical: espacements.sm,
    paddingHorizontal: espacements.xs,
    borderRadius: rayons.md,
  },
  pressee: { backgroundColor: colors.effleurement },
  textes: { flex: 1, minWidth: 0, gap: espacements.xxs },
}));
