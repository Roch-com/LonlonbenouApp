import { View } from 'react-native';
import {
  definitionDevise,
  depensesDuProjet,
  lectureBudget,
  montantLisible,
  type Theme,
} from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';
import {
  useBudgetsLisibles,
  useDepensesLisibles,
  useFinances,
} from '../stores/financesStore';

/**
 * Pôle ③ — l’enveloppe d’un projet (§8.11 : « budget partagé par projet »).
 *
 * ## Rien quand le module est éteint
 *
 * Le cahier veut les finances « entièrement optionnelles ». Un couple qui ne
 * les a pas activées ne doit pas voir apparaître une case budget dans ses
 * projets : ce serait lui rappeler un module dont il n’a pas voulu.
 *
 * ## Le ton, encore
 *
 * `lectureBudget` en cadre `projet` dit « l’enveloppe est dépassée », jamais
 * « vous avez trop dépensé ». Une enveloppe est un repère qu’on s’est donné à
 * deux, pas une limite qu’on aurait fauté à franchir.
 */
export function EnveloppeProjet({ projetId }: { projetId: string }) {
  const reglages = useFinances((e) => e.reglages);
  const budgets = useBudgetsLisibles();
  const depenses = useDepensesLisibles();

  const devise = definitionDevise(reglages.devise);
  const budget = budgets.get(projetId);
  const engage = depensesDuProjet(depenses, projetId).reduce(
    (total, d) => total + d.montant,
    0,
  );
  if (!reglages.actif || (!budget && engage === 0)) return null;
  const lecture = lectureBudget(engage, budget, 'projet');

  return (
    <View style={styles.bloc}>
      <Texte variante="meta">Enveloppe</Texte>
      <Texte variante="corps">
        {budget
          ? `${montantLisible(engage, devise)} sur ${montantLisible(budget, devise)}`
          : `${montantLisible(engage, devise)} déjà engagés`}
      </Texte>
      {lecture ? <Texte variante="petit">{lecture.lecture}</Texte> : null}
    </View>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  bloc: {
    padding: espacements.md,
    borderRadius: rayons.md,
    backgroundColor: colors.fondNuance,
    gap: espacements.xxs,
  },
}));
