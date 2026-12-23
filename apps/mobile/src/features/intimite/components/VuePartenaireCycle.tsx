import { StyleSheet, View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import type { VuePartenaire } from '@lonlonbenu/shared';
import { Carte, Texte } from '@/components/ui';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements, rayons } from '@/design/theme';
import { couleurDePhase } from './couleurDePhase';

interface Props {
  prenomAutre: string;
  vue: VuePartenaire;
  compact?: boolean;
}

/**
 * Ce que voit le partenaire — et **uniquement** ce que le serveur a bien voulu
 * mettre en forme. Ce composant n'a accès à aucune donnée de cycle : ni dates,
 * ni symptômes, ni jour du cycle ne sont jamais descendus jusqu'ici. Il ne
 * peut donc pas en révéler par accident.
 */
export function VuePartenaireCycle({ prenomAutre, vue, compact }: Props) {
  const colors = useCouleurs();

  if (!vue.partage) {
    if (compact) return null;
    return (
      <Carte discrete>
        <Texte variante="surtitre">Cycle</Texte>
        <Texte variante="corpsDoux" style={styles.espace}>
          {prenomAutre} n’a rien mis en partage ici, et c’est entièrement son choix.
          Il n’y a rien à demander ni à attendre.
        </Texte>
      </Carte>
    );
  }

  return (
    <Carte>
      <Texte variante="surtitre">Le cycle de {prenomAutre}</Texte>

      {vue.niveau !== 'discret' ? (
        <View style={styles.phase}>
          <View
            style={[
              styles.pastille,
              { backgroundColor: couleurDePhase(vue.phase, colors) },
            ]}
          />
          <Texte variante="titre">{vue.libellePhase}</Texte>
        </View>
      ) : null}

      <Texte variante="corps" style={styles.espace}>
        {vue.lecture}
      </Texte>

      {/* Ce qu'elle a choisi de dire d'aujourd'hui. Son absence n'est jamais
          signalée : « rien noté » se lirait comme un reproche. */}
      {vue.niveau === 'complet' && vue.ressenti ? (
        <View style={styles.ressenti}>
          {vue.ressenti.energie ? (
            <Texte variante="petit">Énergie · {vue.ressenti.energie}</Texte>
          ) : null}
          {vue.ressenti.humeur ? (
            <Texte variante="petit">Humeur · {vue.ressenti.humeur}</Texte>
          ) : null}
        </View>
      ) : null}

      {vue.niveau !== 'discret' && !compact ? (
        <View style={styles.attentions}>
          {vue.attentions.map((attention) => (
            <Texte key={attention} variante="corpsDoux">
              · {attention}
            </Texte>
          ))}
        </View>
      ) : null}

      <View style={styles.rappel}>
        <Texte variante="petit">{vue.rappel}</Texte>
      </View>
    </Carte>
  );
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  espace: { marginTop: espacements.xs },
  phase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacements.xs,
    marginTop: espacements.xs,
  },
  pastille: { width: 12, height: 12, borderRadius: 6 },
  ressenti: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacements.md,
    marginTop: espacements.md,
    padding: espacements.sm,
    borderRadius: rayons.sm,
    backgroundColor: colors.fondNuance,
  },
  attentions: { marginTop: espacements.md, gap: espacements.xs },
  rappel: {
    marginTop: espacements.md,
    paddingTop: espacements.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.bordure,
  },
}));
