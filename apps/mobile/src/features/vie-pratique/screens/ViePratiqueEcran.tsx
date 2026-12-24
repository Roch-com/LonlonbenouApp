import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Theme } from '@lonlonbenu/shared';
import { stylesDynamiques } from '@/design/stylesDynamiques';
import { useRouter } from 'expo-router';
import { Bouton, Carte, EnTete, Segments, Texte } from '@/components/ui';
import { useSectionDemandee } from '@/lib/useSectionDemandee';
import { EcranOnglet } from '@/components/chrome/EcranOnglet';
import { espacements } from '@/design/theme';
import { ilYA } from '@/lib/temps';
import {
  useSessionServeur,
  useServeurFaitAutorite,
} from '@/features/reglages/stores/sessionServeurStore';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { SectionAgenda } from '../components/SectionAgenda';
import { SectionProjets } from '../components/SectionProjets';
import { SectionFinances } from '../components/SectionFinances';
import { SectionSorties } from '../components/SectionSorties';
import { ecouterLeCanal } from '@/features/presence/services/signalisation';
import { useCycle } from '@/features/intimite/stores/cycleStore';
import { useFinances } from '../stores/financesStore';
import { useViePratique } from '../stores/viePratiqueStore';

type Onglet = 'agenda' | 'projets' | 'sorties' | 'comptes';

/**
 * Pôle ③ — Vie pratique partagée, adossée au serveur.
 *
 * La garde de connexion est ici plutôt que dans chaque section : les trois
 * modules partagent le même chargement et les mêmes conditions d'accès.
 */
export function ViePratiqueEcran() {
  const router = useRouter();
  const autre = useAutre();
  const [onglet, setOnglet] = useState<Onglet>('agenda');
  useSectionDemandee(SEGMENTS, setOnglet);

  const etat = useSessionServeur((e) => e.etat);
  const coupleId = useSessionServeur((e) => e.coupleId);
  const partenaireId = useSessionServeur((e) => e.partenaireId);
  const connecte = useServeurFaitAutorite();

  const chargement = useViePratique((e) => e.chargement);
  const horsLigne = useViePratique((e) => e.horsLigne);
  const erreur = useViePratique((e) => e.erreur);
  const synchroniseeLe = useViePratique((e) => e.synchroniseeLe);
  const charger = useViePratique((e) => e.charger);
  const chargerCycle = useCycle((e) => e.charger);
  const chargerFinances = useFinances((e) => e.charger);

  useEffect(() => {
    if (connecte && coupleId && partenaireId) {
      void charger(coupleId, partenaireId);
      // Le calendrier agrège aussi le cycle. Il ne lit que la vue déjà
      // filtrée par le serveur — rien du tout sans partage — mais encore
      // faut-il l’avoir demandée.
      void chargerCycle(coupleId, partenaireId);
      void chargerFinances(coupleId, partenaireId);
    }
  }, [connecte, coupleId, partenaireId, charger, chargerCycle, chargerFinances]);

  // L'autre vient de changer quelque chose ici : on relit, pour ne pas
  // corriger une version qui n'existe plus.
  useEffect(() => {
    if (!connecte || !coupleId || !partenaireId) return;
    return ecouterLeCanal((message) => {
      if ((message as { sorte: string }).sorte !== 'vie_pratique') return;
      void charger(coupleId, partenaireId);
      void chargerFinances(coupleId, partenaireId);
    });
  }, [connecte, coupleId, partenaireId, charger, chargerFinances]);

  if (etat === 'anonyme' || (etat === 'connecte' && !coupleId)) {
    return (
      <EcranOnglet section="Vie pratique">
        <EnTete titre="S’organiser à deux" />
        <Carte>
          <Texte variante="corpsDoux">
            Reliez vos deux comptes pour partager agenda et projets avec{' '}
            {autre.prenom}.
          </Texte>
          <View style={styles.action}>
            <Bouton
              libelle={etat === 'anonyme' ? 'Se connecter' : 'Relier nos comptes'}
              onPress={() =>
                router.push(etat === 'anonyme' ? '/connexion' : '/appairage')
              }
            />
          </View>
        </Carte>
      </EcranOnglet>
    );
  }

  return (
    <EcranOnglet section="Vie pratique">
      <EnTete titre="S’organiser à deux" />

      <Segments
        etiquette="Sections de la vie pratique"
        segments={SEGMENTS}
        actif={onglet}
        onChanger={setOnglet}
      />

      {horsLigne ? (
        <Carte discrete>
          <Texte variante="petit">
            Hors ligne{synchroniseeLe ? ` · à jour ${ilYA(synchroniseeLe)}` : ''}.
          </Texte>
        </Carte>
      ) : null}

      {erreur ? (
        <Carte discrete>
          <Texte variante="petit" style={styles.erreur}>
            {erreur}
          </Texte>
        </Carte>
      ) : null}

      {chargement && !horsLigne && !synchroniseeLe ? (
        <Carte discrete>
          <Texte variante="corpsDoux">Lecture en cours…</Texte>
        </Carte>
      ) : null}

      {onglet === 'agenda' ? <SectionAgenda /> : null}
      {onglet === 'projets' ? <SectionProjets /> : null}
      {onglet === 'sorties' ? <SectionSorties /> : null}
      {onglet === 'comptes' ? <SectionFinances /> : null}
    </EcranOnglet>
  );
}

const SEGMENTS = [
  { cle: 'agenda', libelle: 'Agenda' },
  { cle: 'projets', libelle: 'Projets' },
  { cle: 'sorties', libelle: 'Sorties' },
  { cle: 'comptes', libelle: 'Comptes' },
] as const satisfies readonly { cle: Onglet; libelle: string }[];

const styles = stylesDynamiques(({ colors }: Theme) => ({
  action: { marginTop: espacements.lg },
  erreur: { color: colors.tendresse },
}));
