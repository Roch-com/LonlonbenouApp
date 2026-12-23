import { View } from 'react-native';
import type { Souvenir, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Carte, LigneContenu, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { dateLongue } from '@/lib/temps';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { useSession } from '@/features/reglages/stores/sessionStore';
import { useViePratique } from '@/features/vie-pratique/stores/viePratiqueStore';
import { useCleDuCouple, useSouvenirs } from '../stores/souvenirsStore';
import { PhotosSouvenir } from './PhotosSouvenir';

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
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const couple = useSession((e) => e.couple);
  const cle = useCleDuCouple();
  const supprimer = useSouvenirs((e) => e.supprimer);
  const projets = useViePratique((e) => e.projets);
  const initiatives = useViePratique((e) => e.initiatives);

  /**
   * Le nom de ce à quoi le souvenir est rattaché (§8.15).
   *
   * Rend `undefined` si la cible n'existe plus : un projet supprimé ne doit pas
   * laisser une étiquette vide sur un souvenir qui, lui, reste valable.
   */
  const nomDeLOrigine = (origine: Souvenir['contenu']['origine']) => {
    if (!origine) return undefined;
    const cible =
      origine.sorte === 'projet'
        ? projets.find((p) => p.id === origine.id)
        : initiatives.find((i) => i.id === origine.id);
    return cible?.titre;
  };

  if (souvenirs.length === 0) {
    return (
      <Carte discrete>
        <Texte variante="corpsDoux">
          Rien encore. Le premier souvenir est souvent celui qu’on croit trop petit
          pour être noté — c’est pourtant celui qu’on relit.
        </Texte>
      </Carte>
    );
  }

  let anneeCourante: string | undefined;

  return (
    <View style={styles.liste}>
      {souvenirs.map((souvenir) => {
        const annee = souvenir.jour.slice(0, 4);
        const nouvelleAnnee = annee !== anneeCourante;
        anneeCourante = annee;
        const auteur = couple.partenaires.find((p) => p.id === souvenir.creePar);

        return (
          <View key={souvenir.id}>
            {nouvelleAnnee ? (
              <Texte variante="surtitre" style={styles.annee}>
                {annee}
              </Texte>
            ) : null}

            <Carte>
              <LigneContenu
                icone={souvenir.sorte === 'lieu' ? 'map-pin' : 'bookmark'}
                titre={souvenir.contenu.titre}
                detail={`${dateLongue(souvenir.jour)}${
                  auteur ? ` · ajouté par ${auteur.prenom}` : ''
                }`}
                {...(coupleId && partenaireId
                  ? {
                      onRetirer: () =>
                        void supprimer(coupleId, partenaireId, souvenir.id),
                    }
                  : {})}
              >
                {nomDeLOrigine(souvenir.contenu.origine) ? (
                  <Texte variante="petit">
                    {souvenir.contenu.origine!.sorte === 'projet'
                      ? 'Projet'
                      : 'Sortie'}{' '}
                    · {nomDeLOrigine(souvenir.contenu.origine)}
                  </Texte>
                ) : null}
              </LigneContenu>

              {souvenir.photos && coupleId ? (
                <PhotosSouvenir
                  cle={cle}
                  coupleId={coupleId}
                  ids={souvenir.photos}
                  titre={souvenir.contenu.titre}
                />
              ) : null}

              {souvenir.contenu.note ? (
                <Texte variante="corpsDoux" style={styles.note}>
                  {souvenir.contenu.note}
                </Texte>
              ) : null}
            </Carte>
          </View>
        );
      })}
    </View>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  liste: { gap: espacements.md },
  annee: { marginTop: espacements.md, marginBottom: espacements.xs },
  note: { marginTop: espacements.sm },
}));
