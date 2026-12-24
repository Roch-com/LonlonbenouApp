import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import {
  definitionHumeur,
  definitionStatut,
  type CodeHumeur,
  type CodeStatut,
} from '@lonlonbenu/shared';
import { Avatar, Carte, Jeton, Pictogramme, Texte } from '@/components/ui';
import { espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { usePresenceLisible } from '../hooks/useLecturesDechiffrees';

/**
 * Ce que je vois de l'autre.
 *
 * Symétrique par construction, et désormais **garanti par le serveur** : sans
 * réciprocité, son statut n'est même pas descendu jusqu'ici. La carte ne peut
 * donc pas le révéler par erreur d'affichage.
 */
export function CarteDuPartenaire() {
  const router = useRouter();
  const autre = useAutre();
  const { autre: statut, humeurDeLautre, partageActif } = usePresenceLisible();

  const portrait = (
    <Pressable
      onPress={() => router.push('/profil?de=autre')}
      accessibilityRole="button"
      accessibilityLabel={`Profil de ${autre.prenom}`}
    >
      <Avatar partenaire={autre} taille={52} />
    </Pressable>
  );

  if (!partageActif) {
    return (
      <Carte discrete>
        <View style={styles.entete}>
          {portrait}
          <View style={styles.identite}>
            <Texte variante="titre">{autre.prenom}</Texte>
            <Texte variante="petit">
              Présence non partagée. Rien n’est visible, pour l’un comme pour
              l’autre.
            </Texte>
          </View>
        </View>
      </Carte>
    );
  }

  return (
    <Carte>
      <View style={styles.entete}>
        {portrait}
        <View style={styles.identite}>
          <Texte variante="titre">{autre.prenom}</Texte>
          {statut ? (
            <Texte variante="petit">
              {definitionStatut(statut.code as CodeStatut).lecture} ·{' '}
              {ilYA(statut.majLe)}
            </Texte>
          ) : (
            <Texte variante="petit">N’a pas encore partagé de statut</Texte>
          )}
        </View>
        {statut ? (
          <Jeton emoji={definitionStatut(statut.code as CodeStatut).emoji} />
        ) : null}
      </View>

      {statut?.note ? (
        <Texte variante="corpsDoux" style={styles.note}>
          « {statut.note} »
        </Texte>
      ) : null}

      {humeurDeLautre ? (
        <View style={styles.humeur}>
          <Pictogramme
            emoji={definitionHumeur(humeurDeLautre.code as CodeHumeur).emoji}
          />
          <Texte variante="petit" style={styles.humeurTexte}>
            {definitionHumeur(humeurDeLautre.code as CodeHumeur).libelle}
            {humeurDeLautre.mot ? ` — ${humeurDeLautre.mot}` : ''}
          </Texte>
        </View>
      ) : null}
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  entete: { flexDirection: 'row', alignItems: 'center', gap: espacements.md },
  identite: { flex: 1, gap: espacements.xxs },
  note: { marginTop: espacements.md, fontStyle: 'italic' },
  humeurTexte: { flex: 1 },
  humeur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xs,
    marginTop: espacements.md,
    paddingTop: espacements.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.bordure,
  },
}));
