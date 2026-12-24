import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AXES_SUGGERES,
  definitionImportance,
  IMPORTANCES,
  IMPORTANCE_PAR_DEFAUT,
  THEMES_AXE,
  type AxeVisible,
  type NiveauImportance,
  type ThemeAxe,
} from '@lonlonbenu/shared';
import { Champ, Puce, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { FormulaireFeuille } from '@/features/vie-pratique/components/FormulaireFeuille';
import { Relecture } from './Relecture';

interface Props {
  /** Présent : on corrige. Absent : on ouvre. */
  axe?: AxeVisible;
  /** Faux quand l'axe a été ouvert par l'autre : son poids n'est pas à nous. */
  avecImportance?: boolean;
  /** Rend faux si rien n'est parti ; la saisie reste alors en place. */
  onValider: (
    theme: ThemeAxe,
    titre: string,
    importance?: NiveauImportance,
  ) => Promise<boolean>;
  onFermer: () => void;
  erreur?: string | undefined;
}

/** Le même formulaire pour ouvrir un axe et pour le corriger. */
export function FormulaireAxe({
  axe,
  avecImportance = true,
  onValider,
  onFermer,
  erreur,
}: Props) {
  const [theme, setTheme] = useState<ThemeAxe>(axe?.theme ?? 'communication');
  const [titre, setTitre] = useState(axe?.titre ?? '');
  // Un axe ancien peut n'avoir aucune importance : on n'en invente pas une.
  const [importance, setImportance] = useState<NiveauImportance | undefined>(
    axe ? axe.importance : IMPORTANCE_PAR_DEFAUT,
  );

  return (
    <FormulaireFeuille
      libelle={axe ? 'Enregistrer' : 'Ouvrir l’axe'}
      complet={!!titre.trim()}
      onValider={() =>
        onValider(theme, titre.trim(), avecImportance ? importance : undefined)
      }
      onFini={onFermer}
      onAnnuler={onFermer}
      erreur={erreur}
    >
      <View style={styles.puces}>
        {THEMES_AXE.map((t) => (
          <Puce
            key={t.code}
            libelle={t.libelle}
            emoji={t.emoji}
            active={theme === t.code}
            onPress={() => setTheme(t.code)}
          />
        ))}
      </View>

      <Champ
        etiquette="De quoi s’agit-il ?"
        placeholder="Le sujet, en une phrase."
        value={titre}
        onChangeText={setTitre}
      />

      <Relecture texte={titre} />

      {/* §8.5 : « niveau d'importance ». Il dit ce que le sujet pèse pour
          celui qui l'ouvre — ce n'est pas une échéance imposée à l'autre. */}
      {avecImportance ? (
        <>
          <Texte variante="meta">Ce que ça pèse pour vous :</Texte>
          <View style={styles.puces}>
            {IMPORTANCES.map((i) => (
              <Puce
                key={i.code}
                libelle={i.libelle}
                active={importance === i.code}
                onPress={() => setImportance(i.code)}
              />
            ))}
          </View>
          {importance ? (
            <Texte variante="petit">
              {definitionImportance(importance).lecture}
            </Texte>
          ) : null}
        </>
      ) : null}

      {axe ? null : (
        <>
          <Texte variante="meta">Ou partez d’une amorce :</Texte>
          <View style={styles.puces}>
            {AXES_SUGGERES.map((s) => (
              <Puce
                key={s.titre}
                libelle={s.titre}
                active={titre === s.titre}
                onPress={() => {
                  setTitre(s.titre);
                  setTheme(s.theme);
                }}
              />
            ))}
          </View>
        </>
      )}

    </FormulaireFeuille>
  );
}

const styles = StyleSheet.create({
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: espacements.xs },
});
