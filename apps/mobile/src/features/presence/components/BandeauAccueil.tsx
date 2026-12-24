import { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Theme } from '@lonlonbenu/shared';
import {
  FENETRE_JOURS,
  LIBELLES_BANDE,
  evenementsAVenir,
  prochaineEcheanceProjet,
  quand,
  scoreDuCouple,
} from '@lonlonbenu/shared';
import { CarteLien, Texte } from '@/components/ui';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { espacements } from '@/design/theme';
import { useGestes } from '@/features/croissance/hooks/useGestes';
import { useAttentes } from '@/features/reglages/hooks/useAttentes';
import { useViePratique } from '@/features/vie-pratique/stores/viePratiqueStore';
import { usePartageServeurActif } from '@/features/reglages/stores/partagesServeurStore';
import { useAutre, useMoi } from '@/features/reglages/stores/sessionStore';
import { useSessionServeur } from '@/features/reglages/stores/sessionServeurStore';
import { useHistoriqueCouvert, useNoteRecue } from '../hooks/useHistorique';
import { Carrousel, type Diapositive } from './Carrousel';

/**
 * Bandeau d'accueil : ce qui mérite d'être vu aujourd'hui.
 *
 * ## Ce qui décide de l'ordre
 *
 * Ce que les cartes demandent d'attention. Le compteur n'en fait plus partie :
 * c'est l'identité du couple, il se tient en couverture, juste au-dessus.
 *
 * ## Ce qui décide de la présence
 *
 * **Une carte sans contenu n'apparaît pas.** Un « Aujourd'hui : rien de prévu »
 * qui défile chaque jour n'informe de rien et dilue les cartes qui, elles,
 * disent quelque chose.
 */
export function BandeauAccueil() {
  const moi = useMoi();
  const autre = useAutre();
  const partenaires = useSessionServeur((e) => e.partenaires);

  const router = useRouter();
  const attentes = useAttentes();
  const evenements = useViePratique((e) => e.evenements);
  const projets = useViePratique((e) => e.projets);
  const gestes = useGestes();
  const scoreActif = usePartageServeurActif('score');
  // Un score calculé sur la moitié de la période serait faux, et trop bas.
  const scoreCouvert = useHistoriqueCouvert(FENETRE_JOURS + 1, scoreActif);

  const maintenant = new Date().toISOString();

  const aVenir = useMemo(
    () => evenementsAVenir(evenements, maintenant).slice(0, 2),
    [evenements, maintenant],
  );

  // §8.1 demande « la prochaine échéance de projet » sur l'accueil : l'agenda
  // seul ne la portait pas, un jalon n'étant pas un événement de calendrier.
  const echeance = useMemo(() => prochaineEcheanceProjet(projets), [projets]);

  // §8.1 demande aussi « la dernière note douce reçue ». On ne montre que
  // celles de l'autre : relire les siennes n'a jamais fait plaisir à personne.
  const noteRecue = useNoteRecue();

  const score = useMemo(() => {
    // Le serveur fait autorité, mais il peut ne pas avoir encore répondu ;
    // sans repli, la carte disparaissait et il ne restait qu'une diapositive —
    // un carrousel d'un seul élément ne défile pas et paraît cassé.
    const ids = partenaires?.map((p) => p.id) ?? [moi.id, autre.id];
    if (ids.length !== 2) return undefined;
    return scoreDuCouple(gestes, [ids[0]!, ids[1]!], maintenant);
  }, [gestes, partenaires, moi.id, autre.id, maintenant]);

  const diapositives: Diapositive[] = [];

  if (aVenir.length > 0) {
    diapositives.push({
      cle: 'agenda',
      contenu: (
        <CarteLien
          surtitre="Ce qui arrive"
          etiquette="Ouvrir l’agenda"
          onPress={() => router.navigate('/pratique?section=agenda' as never)}
        >
          <View style={styles.liste}>
            {aVenir.map((e) => (
              <View key={e.id} style={styles.ligne}>
                <Texte variante="corps" numberOfLines={2}>
                  {e.titre}
                </Texte>
                <Texte variante="meta">{quand(e.debut, maintenant)}</Texte>
              </View>
            ))}
          </View>
        </CarteLien>
      ),
    });
  }

  if (noteRecue) {
    diapositives.push({
      cle: 'note',
      contenu: (
        <CarteLien
          surtitre={`Un mot de ${autre.prenom}`}
          etiquette="Ouvrir la conversation"
          onPress={() => router.navigate('/chat' as never)}
        >
          <Texte variante="titre" style={styles.titre}>
            « {noteRecue.texte} »
          </Texte>
          <Texte variante="meta">{quand(noteRecue.envoyeLe, maintenant)}</Texte>
        </CarteLien>
      ),
    });
  }

  if (echeance) {
    diapositives.push({
      cle: 'echeance',
      contenu: (
        <CarteLien
          surtitre="Prochaine échéance"
          etiquette="Ouvrir les projets"
          onPress={() => router.navigate('/pratique?section=projets' as never)}
        >
          <Texte variante="titre" style={styles.titre}>
            {echeance.jalon.titre}
          </Texte>
          <Texte variante="corpsDoux">
            {echeance.projetTitre} · {quand(echeance.jalon.echeance!, maintenant)}
          </Texte>
        </CarteLien>
      ),
    });
  }

  const premiere = attentes[0];
  if (premiere) {
    const total = attentes.reduce((somme, a) => somme + a.nombre, 0);
    diapositives.push({
      cle: 'attente',
      contenu: (
        <CarteLien
          surtitre="Ce qui vous attend"
          etiquette="Ouvrir ce qui vous attend"
          onPress={premiere.ouvrir}
        >
          <Texte variante="titre" style={styles.titre}>
            {total} chose{total > 1 ? 's' : ''} à lire
          </Texte>
          <Texte variante="corpsDoux">
            {attentes.map((a) => a.titre).join(' · ')}
          </Texte>
        </CarteLien>
      ),
    });
  }

  // Sans l’accord des deux, le score n’existe pas — ici non plus.
  if (score && scoreActif && scoreCouvert) {
    diapositives.push({
      cle: 'elan',
      contenu: (
        <CarteLien
          surtitre="Votre élan"
          etiquette="Ouvrir votre élan"
          onPress={() => router.navigate('/croissance?section=elan' as never)}
        >
          <Texte variante="titre" style={styles.titre}>
            {LIBELLES_BANDE[score.bande]}
          </Texte>
          <Texte variante="corpsDoux">
            {score.joursVivants} jour
            {score.joursVivants > 1 ? 's vivants' : ' vivant'} sur les{' '}
            {score.fenetreJours} derniers
          </Texte>
        </CarteLien>
      ),
    });
  }

  return <Carrousel diapositives={diapositives} />;
}

const styles = stylesDynamiques((_theme: Theme) => ({
  liste: { marginTop: espacements.md, gap: espacements.md },
  ligne: { gap: espacements.xxs },
  titre: { marginTop: espacements.xxs, marginBottom: espacements.xxs },
}));
