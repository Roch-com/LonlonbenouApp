import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { STATUTS, type Position, type Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import {
  Bouton,
  Carte,
  FeuilleActions,
  LigneContenu,
  Texte,
} from '@/components/ui';
import { espacements, rayons } from '@/design/theme';
import { releverLaPosition } from '../services/positionAppareil';
import { usePosition } from '../stores/positionStore';
import { useLieux, type LieuFavori } from '../stores/lieuxStore';
import { FormulaireLieu } from './FormulaireLieu';

/**
 * Pôle ① — lieux favoris (§8.2).
 *
 * ## Ce que l'autre reçoit
 *
 * Le nom du lieu, jamais ses coordonnées. Vous enregistrez « Maison » ici, et
 * votre partenaire voit « est à la maison » — l'adresse ne quitte pas ce
 * téléphone. Une liste de lieux nommés est bien plus révélatrice qu'une
 * position ponctuelle : elle dit où l'on dort, où l'on travaille, où vit sa
 * famille, et elle reste vraie des années.
 *
 * ## Un geste, pas une automatisation
 *
 * On enregistre le lieu où l'on se trouve, en le nommant. Pas de détection
 * automatique des lieux fréquentés : deviner que quelqu'un passe ses nuits à
 * telle adresse et le lui proposer serait exactement la surveillance douce que
 * ce projet refuse, même bien intentionnée.
 */
export function LieuxFavoris() {
  const mienne = usePosition((e) => e.mienne);
  /** Relevée à l'ouverture du formulaire, et jamais envoyée d'ici. */
  const [ici, setIci] = useState<Position>();
  const position = ici ?? mienne;
  const permission = usePosition((e) => e.permission);
  const lieux = useLieux((e) => e.lieux);
  const ajouter = useLieux((e) => e.ajouter);
  const modifier = useLieux((e) => e.modifier);
  const supprimer = useLieux((e) => e.supprimer);

  // Le lieu reste retenu pendant que la feuille se referme.
  const [choisi, setChoisi] = useState<LieuFavori>();
  const [feuille, setFeuille] = useState(false);
  /** L'identifiant du lieu corrigé, ou « nouveau ». */
  const [saisie, setSaisie] = useState<string>();

  if (permission !== 'accordee') return null;

  const fermer = () => setSaisie(undefined);

  return (
    <Carte>
      <Texte variante="surtitre">Mes lieux</Texte>
      <Texte variante="petit" style={styles.mention}>
        Gardés sur ce téléphone. L’adresse n’est jamais partagée.
      </Texte>

      {lieux.length > 0 ? (
        <View style={styles.liste}>
          {lieux.map((lieu) =>
            saisie === lieu.id ? (
              <FormulaireLieu
                key={lieu.id}
                lieu={lieu}
                onValider={(corrige) => modifier(lieu.id, corrige)}
                onFermer={fermer}
              />
            ) : (
              <Pressable
                key={lieu.id}
                onPress={() => {
                  setChoisi(lieu);
                  setFeuille(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${lieu.nom}, ${detail(lieu)}`}
                accessibilityHint="Ouvre les actions"
                style={({ pressed }) => [styles.touche, pressed && styles.pressee]}
              >
                <LigneContenu
                  icone="map-pin"
                  titre={lieu.nom}
                  detail={detail(lieu)}
                />
              </Pressable>
            ),
          )}
        </View>
      ) : null}

      {saisie === 'nouveau' ? (
        <FormulaireLieu
          possible={!!position}
          onValider={({ nom, statut, rayonM }) => {
            if (position) ajouter(nom, position, statut, rayonM);
          }}
          onFermer={fermer}
        />
      ) : (
        <View style={styles.ajout}>
          <Bouton
            libelle="Enregistrer ce lieu"
            ton="secondaire"
            icone="map-pin"
            onPress={() => {
              setSaisie('nouveau');
              setIci(undefined);
              void releverLaPosition().then(setIci, () => undefined);
            }}
          />
        </View>
      )}

      {choisi ? (
        <FeuilleActions
          visible={feuille}
          onFermer={() => setFeuille(false)}
          titre={choisi.nom}
          actions={[
            {
              libelle: 'Modifier',
              icone: 'edit-2',
              onPress: () => setSaisie(choisi.id),
            },
            {
              libelle: 'Supprimer',
              icone: 'trash-2',
              grave: true,
              annulable: true,
              onPress: () => supprimer(choisi.id),
            },
          ]}
        />
      ) : null}
    </Carte>
  );
}

/** Le statut se lit en clair : son code n'a de sens que pour l'application. */
function detail(lieu: LieuFavori): string {
  const statut = STATUTS.find((s) => s.code === lieu.statut)?.libelle;
  return statut
    ? `Statut « ${statut} » à l’arrivée · ${lieu.rayonM} m`
    : `${lieu.rayonM} m autour`;
}

const styles = stylesDynamiques(({ colors }: Theme) => ({
  mention: { marginTop: espacements.xs },
  liste: { marginTop: espacements.md, gap: espacements.sm },
  ajout: { marginTop: espacements.md },
  touche: { borderRadius: rayons.md },
  pressee: { backgroundColor: colors.effleurement },
}));
