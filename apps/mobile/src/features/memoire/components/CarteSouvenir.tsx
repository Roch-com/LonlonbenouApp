import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Souvenir, Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { Carte, FeuilleActions, LigneContenu, Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';
import { dateLongue } from '@/lib/temps';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { useSession } from '@/features/reglages/stores/sessionStore';
import { useViePratique } from '@/features/vie-pratique/stores/viePratiqueStore';
import { useSouvenirs } from '../stores/souvenirsStore';
import { FormulaireSouvenir } from './FormulaireSouvenir';
import { PhotosSouvenir } from './PhotosSouvenir';

interface Props {
  souvenir: Souvenir;
  /** Dérivée une fois pour toute la liste. */
  cle: Uint8Array | undefined;
}

/**
 * Un souvenir, dans l'album comme sur la carte des lieux.
 *
 * Il appartient aux deux : chacun peut le corriger ou le retirer. Le toucher
 * ouvre ses actions.
 */
export function CarteSouvenir({ souvenir, cle }: Props) {
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const couple = useSession((e) => e.couple);
  const modifier = useSouvenirs((e) => e.modifier);
  const supprimer = useSouvenirs((e) => e.supprimer);
  const erreur = useSouvenirs((e) => e.erreur);
  const projets = useViePratique((e) => e.projets);
  const initiatives = useViePratique((e) => e.initiatives);

  const [feuille, setFeuille] = useState(false);
  const [correction, setCorrection] = useState(false);

  const { contenu, photos } = souvenir;
  const auteur = couple.partenaires.find((p) => p.id === souvenir.creePar);

  // Rien si la cible n'existe plus : un projet supprimé ne doit pas laisser une
  // étiquette vide sur un souvenir qui, lui, reste valable (§8.15).
  const origine = contenu.origine;
  const nomDeLOrigine = origine
    ? (origine.sorte === 'projet' ? projets : initiatives).find(
        (c) => c.id === origine.id,
      )?.titre
    : undefined;

  if (correction && coupleId && partenaireId) {
    return (
      <Carte>
        <Texte variante="surtitre">Modifier le souvenir</Texte>
        <FormulaireSouvenir
          sorte={souvenir.sorte}
          souvenir={souvenir}
          onValider={({ jour, titre, note, origine: lien, retirees, ajoutees }) =>
            modifier(
              coupleId,
              partenaireId,
              souvenir.id,
              jour,
              // Le reste du contenu, position comprise, est conservé.
              { ...contenu, titre, note, origine: lien },
              { retirees, ajoutees },
            )
          }
          onFermer={() => setCorrection(false)}
        />
        {erreur ? (
          <Texte variante="petit" style={styles.erreur}>
            {erreur}
          </Texte>
        ) : null}
      </Carte>
    );
  }

  return (
    <Carte>
      <Pressable
        disabled={!coupleId || !partenaireId}
        onPress={() => setFeuille(true)}
        accessibilityRole="button"
        accessibilityLabel={`${contenu.titre}, ${dateLongue(souvenir.jour)}`}
        accessibilityHint="Ouvre les actions"
        style={({ pressed }) => [styles.touche, pressed && styles.pressee]}
      >
        <LigneContenu
          icone={souvenir.sorte === 'lieu' ? 'map-pin' : 'bookmark'}
          titre={contenu.titre}
          detail={`${dateLongue(souvenir.jour)}${
            auteur ? ` · par ${auteur.prenom}` : ''
          }`}
        >
          {origine && nomDeLOrigine ? (
            <Texte variante="petit">
              {origine.sorte === 'projet' ? 'Projet' : 'Sortie'} · {nomDeLOrigine}
            </Texte>
          ) : null}
        </LigneContenu>
      </Pressable>

      {photos && photos.length > 0 && coupleId ? (
        <PhotosSouvenir
          cle={cle}
          coupleId={coupleId}
          ids={photos}
          videos={souvenir.videos}
          titre={contenu.titre}
        />
      ) : null}

      {contenu.note ? (
        <View style={styles.note}>
          <Texte variante="corpsDoux">{contenu.note}</Texte>
        </View>
      ) : null}

      <FeuilleActions
        visible={feuille}
        onFermer={() => setFeuille(false)}
        titre={contenu.titre}
        sousTitre={dateLongue(souvenir.jour)}
        actions={[
          {
            libelle: 'Modifier',
            icone: 'edit-2',
            onPress: () => setCorrection(true),
          },
          {
            libelle: 'Supprimer',
            icone: 'trash-2',
            grave: true,
            annulable: true,
            ...(photos && photos.length > 0
              ? { consequence: 'Ses photos et vidéos aussi, chez vous deux.' }
              : {}),
            onPress: () => supprimer(coupleId!, partenaireId!, souvenir.id),
          },
        ]}
        erreur={erreur}
      />
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  touche: { borderRadius: rayons.md },
  pressee: { backgroundColor: colors.effleurement },
  note: { marginTop: espacements.sm },
  erreur: { color: colors.tendresse, marginTop: espacements.sm },
}));
