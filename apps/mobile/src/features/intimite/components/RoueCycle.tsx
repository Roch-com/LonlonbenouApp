import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { definitionPhase, type CodePhase, type Theme } from '@lonlonbenu/shared';
import { Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useCouleurs } from '@/design/ThemeProvider';
import { espacements } from '@/design/theme';
import { couleurDePhase } from './couleurDePhase';

/**
 * Le strict nécessaire au dessin, plutôt que l'état entier du cycle : le
 * partenaire à qui l'on a ouvert les dates ne reçoit pas cet état.
 */
export interface DonneesRoue {
  jourDuCycle: number;
  dureeCycle: number;
  phase: CodePhase;
  /** Jours du cycle, à partir de 1. */
  segments: readonly { phase: CodePhase; debut: number; fin: number }[];
}

interface Props {
  cycle: DonneesRoue;
  taille?: number;
  /** Sans texte ni légende, pour la carte d'accueil. */
  compacte?: boolean;
}

/** Point du cercle à une fraction de tour, en partant du haut. */
function point(centre: number, rayon: number, tour: number) {
  const angle = tour * 2 * Math.PI - Math.PI / 2;
  return {
    x: centre + rayon * Math.cos(angle),
    y: centre + rayon * Math.sin(angle),
  };
}

function arc(centre: number, rayon: number, de: number, a: number): string {
  const debut = point(centre, rayon, de);
  const fin = point(centre, rayon, a);
  const grand = a - de > 0.5 ? 1 : 0;
  return `M ${debut.x} ${debut.y} A ${rayon} ${rayon} 0 ${grand} 1 ${fin.x} ${fin.y}`;
}

/**
 * La roue du cycle : une phase par arc, et un repère sur le jour en cours.
 *
 * Un cycle revient. Une barre avec un début et une fin le raconte comme une
 * échéance ; un cercle dit la même chose sans compte à rebours.
 */
export function RoueCycle({ cycle, taille = 232, compacte }: Props) {
  const colors = useCouleurs();
  const { segments, dureeCycle: total } = cycle;

  const epaisseur = compacte ? 6 : 16;
  const centre = taille / 2;
  // Le repère du jour déborde de l'anneau : on lui garde sa place.
  const rayon = centre - epaisseur / 2 - (compacte ? 2 : 6);
  const interstice = compacte ? 0 : 0.006;

  const jour = Math.min(cycle.jourDuCycle, total);
  const repere = point(centre, rayon, (jour - 0.5) / total);
  const phase = definitionPhase(cycle.phase).libelle;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Jour ${cycle.jourDuCycle} du cycle, sur ${total} estimés. Phase en cours : ${phase}.`}
      style={styles.bloc}
    >
      <View style={{ width: taille, height: taille }}>
        <Svg width={taille} height={taille}>
          {segments.map((segment) => (
            <Path
              key={segment.debut}
              d={arc(
                centre,
                rayon,
                (segment.debut - 1) / total + interstice,
                segment.fin / total - interstice,
              )}
              stroke={couleurDePhase(segment.phase, colors)}
              strokeWidth={epaisseur}
              fill="none"
            />
          ))}
          <Circle
            cx={repere.x}
            cy={repere.y}
            r={compacte ? 5 : 13}
            fill={colors.fondEleve}
            stroke={colors.texte}
            strokeWidth={compacte ? 2 : 3}
          />
        </Svg>
        {!compacte ? (
          <View style={styles.centre}>
            <Texte variante="surtitre">Jour</Texte>
            <Texte variante="afficheXl">{cycle.jourDuCycle}</Texte>
            <Texte variante="petit" style={styles.phase} numberOfLines={2}>
              {phase}
            </Texte>
          </View>
        ) : null}
      </View>

      {!compacte ? (
        <View style={styles.legende}>
          {segments.map((segment) => (
            <View key={segment.debut} style={styles.item}>
              <View
                style={[
                  styles.pastille,
                  { backgroundColor: couleurDePhase(segment.phase, colors) },
                ]}
              />
              <Texte variante="meta">
                {definitionPhase(segment.phase).libelle}
              </Texte>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = stylesDynamiques((_theme: Theme) => ({
  bloc: { alignItems: 'center', gap: espacements.md },
  centre: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: espacements.xl,
  },
  phase: { textAlign: 'center' },
  legende: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: espacements.md,
    rowGap: espacements.xs,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: espacements.xxs },
  pastille: { width: 8, height: 8, borderRadius: 4 },
}));
