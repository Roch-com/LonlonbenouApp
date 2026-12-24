import { View } from 'react-native';
import type { Souvenir, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { EtatVide, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { useCleDuCouple } from '../stores/souvenirsStore';
import { CarteSouvenir } from './CarteSouvenir';

interface Props {
  souvenirs: readonly Souvenir[];
}

/**
 * L'album, du plus récent au plus ancien, regroupé par année.
 *
 * L'année comme séparateur plutôt que le mois : un album de couple se remplit
 * de quelques entrées par mois au mieux, et découper par mois donnerait une
 * suite de titres presque vides.
 */
export function ListeSouvenirs({ souvenirs }: Props) {
  const cle = useCleDuCouple();

  if (souvenirs.length === 0) {
    return (
      <EtatVide icone="image" ton="tendresse">
        Votre premier souvenir commence ici.
      </EtatVide>
    );
  }

  let anneeCourante: string | undefined;

  return (
    <View style={styles.liste}>
      {souvenirs.map((souvenir) => {
        const annee = souvenir.jour.slice(0, 4);
        const nouvelleAnnee = annee !== anneeCourante;
        anneeCourante = annee;

        return (
          <View key={souvenir.id}>
            {nouvelleAnnee ? (
              <Texte variante="surtitre" style={styles.annee}>
                {annee}
              </Texte>
            ) : null}

            <CarteSouvenir souvenir={souvenir} cle={cle} />
          </View>
        );
      })}
    </View>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  liste: { gap: espacements.md },
  annee: { marginTop: espacements.md, marginBottom: espacements.xs },
}));
