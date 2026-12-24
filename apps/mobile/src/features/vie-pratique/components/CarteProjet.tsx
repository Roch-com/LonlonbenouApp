import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  avancementProjet,
  definitionCategorieProjet,
  encoreSecret,
  LIBELLES_ETAT_PROJET,
  quand,
  type Projet,
  type Theme,
} from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { Carte, Jeton, Texte } from '@/components/ui';
import { espacements, rayons } from '@/design/theme';

interface Props {
  projet: Projet;
  maintenant: string;
  onOuvrir: () => void;
}

/** Un projet d'un coup d'œil. Tout le reste se fait dans sa fiche. */
export function CarteProjet({ projet, maintenant, onOuvrir }: Props) {
  const colors = useCouleurs();
  const avancement = avancementProjet(projet, maintenant);
  const prochain = avancement.prochainJalon;
  const enRetard = avancement.enRetard.length;

  return (
    <Carte>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ouvrir le projet ${projet.titre}`}
        onPress={onOuvrir}
        style={({ pressed }) => pressed && styles.pressee}
      >
        <View style={styles.rangeeTitre}>
          {projet.categorie ? (
            <Jeton emoji={definitionCategorieProjet(projet.categorie).emoji} />
          ) : null}
          <Texte variante="titre" style={styles.titre}>
            {projet.titre}
          </Texte>
          <Feather name="chevron-right" size={18} color={colors.texteVoile} />
        </View>
        {projet.intention ? (
          <Texte variante="corpsDoux" numberOfLines={2} style={styles.intention}>
            {projet.intention}
          </Texte>
        ) : null}

        <View style={styles.jauge}>
          <View style={styles.piste}>
            <View
              style={[styles.remplissage, { width: `${avancement.pourcentage}%` }]}
            />
          </View>
          <Texte variante="meta">
            {[
              // Rappelle à qui l'a préparé que l'autre ne le voit pas encore.
              encoreSecret(projet, maintenant) && 'Surprise',
              LIBELLES_ETAT_PROJET[avancement.etat],
              avancement.total > 0
                ? `${avancement.faits} étape${avancement.faits > 1 ? 's' : ''} sur ${avancement.total}`
                : 'aucune étape',
              projet.echeance && quand(projet.echeance, maintenant),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Texte>
        </View>

        {prochain ? (
          <Texte variante="petit" style={styles.prochain}>
            Prochaine : {prochain.titre}
            {prochain.echeance ? ` · ${quand(prochain.echeance, maintenant)}` : ''}
          </Texte>
        ) : null}

        {enRetard > 0 ? (
          <Texte variante="petit" style={styles.retard}>
            {enRetard > 1
              ? `${enRetard} dates passées, à revoir ensemble`
              : 'Une date passée, à revoir ensemble'}
          </Texte>
        ) : null}
      </Pressable>
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  pressee: { opacity: 0.6 },
  rangeeTitre: { flexDirection: 'row', alignItems: 'center', gap: espacements.sm },
  titre: { flex: 1, minWidth: 0 },
  intention: { marginTop: espacements.xxs },
  jauge: { marginTop: espacements.md, gap: espacements.xs },
  piste: {
    height: 6,
    borderRadius: rayons.rond,
    backgroundColor: colors.fondNuance,
    overflow: 'hidden',
  },
  remplissage: {
    height: '100%',
    borderRadius: rayons.rond,
    backgroundColor: colors.accent,
  },
  prochain: { marginTop: espacements.sm },
  retard: { marginTop: espacements.xxs, color: colors.tendresse },
}));
