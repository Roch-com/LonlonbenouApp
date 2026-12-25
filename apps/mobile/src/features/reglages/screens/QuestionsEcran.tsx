import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Theme } from '@lonlonbenu/shared';
import { Carte, EnTete, Texte } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { chrome, espacements, polices } from '@/design/theme';

/**
 * Chaque réponse décrit ce que le code fait. Une règle qui change ailleurs se
 * corrige aussi ici : une aide fausse vaut moins que pas d'aide.
 */
const QUESTIONS = [
  {
    question: 'Qui peut lire nos messages ?',
    reponse:
      'Vous deux, personne d’autre. Ils sont chiffrés sur vos téléphones et notre serveur ne sait pas les ouvrir.',
  },
  {
    question: 'Mes messages me suivent-ils sur un nouveau téléphone ?',
    reponse:
      'Oui, avec votre code de secours. Créez-le dans « Sauvegarde des messages » avant de changer de téléphone.',
  },
  {
    question: 'L’autre voit-il mes appareils connectés ?',
    reponse: 'Non. Personne d’autre que vous n’en voit la liste.',
  },
  {
    question: 'J’ai perdu mon téléphone, que faire ?',
    reponse:
      'Depuis un autre appareil, déconnectez-le dans « Appareils connectés », puis changez votre mot de passe. Votre code de secours vous rendra vos messages.',
  },
  {
    question: 'Et si j’arrête de partager ma position ?',
    reponse:
      'Le partage s’arrête dans les deux sens, tout de suite. Vous en êtes prévenus tous les deux.',
  },
  {
    question: 'Qui décide de ce qui est visible du cycle ?',
    reponse:
      'La personne concernée, et elle seule. Changer de niveau n’envoie aucune notification.',
  },
  {
    question: 'Peut-on reprendre une lettre envoyée ?',
    reponse:
      'Non, l’envoi est définitif. Un brouillon, lui, reste sur votre téléphone.',
  },
  {
    question: 'Un SOS passe-t-il la nuit ?',
    reponse:
      'Oui, toujours : ni le silence nocturne, ni une pause ne le retiennent dans l’application.',
  },
  {
    question: 'Que montre une notification sur l’écran verrouillé ?',
    reponse: 'La rubrique, jamais ce qui a été écrit.',
  },
  {
    question: 'Se tromper de code efface-t-il quelque chose ?',
    reponse: 'Jamais. Après plusieurs essais, il faut seulement patienter un peu.',
  },
  {
    question: 'Que devient notre espace si je supprime mon compte ?',
    reponse:
      'Vos comptes sont d’abord séparés et l’espace commun est effacé. L’autre en est prévenu.',
  },
] as const;

/** Pôle ⑥ — questions fréquentes, repliées. */
export function QuestionsEcran() {
  const colors = useCouleurs();
  const [ouverte, setOuverte] = useState<number>();

  return (
    <EcranModale section="Aide" retour>
      <EnTete titre="Questions fréquentes" />
      <Carte compacte>
        {QUESTIONS.map(({ question, reponse }, rang) => {
          const depliee = ouverte === rang;
          return (
            <View key={question} style={rang > 0 && styles.separee}>
              <Pressable
                onPress={() => setOuverte(depliee ? undefined : rang)}
                accessibilityRole="button"
                accessibilityState={{ expanded: depliee }}
                accessibilityLabel={question}
                style={({ pressed }) => [
                  styles.question,
                  pressed && styles.pressee,
                ]}
              >
                <Texte variante="corps" style={styles.titre}>
                  {question}
                </Texte>
                <Feather
                  name={depliee ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.texteVoile}
                />
              </Pressable>
              {depliee ? (
                <Texte variante="corpsDoux" style={styles.reponse}>
                  {reponse}
                </Texte>
              ) : null}
            </View>
          );
        })}
      </Carte>
    </EcranModale>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  separee: { borderTopWidth: 1, borderTopColor: colors.bordure },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.sm,
    minHeight: chrome.toucheMin,
    paddingVertical: espacements.sm,
    paddingHorizontal: espacements.xs,
  },
  pressee: { opacity: 0.6 },
  titre: { flex: 1, minWidth: 0, fontFamily: polices.corpsMoyen },
  reponse: { paddingHorizontal: espacements.xs, paddingBottom: espacements.md },
}));
