import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { EnTete, Segments } from '@/components/ui';
import { useSectionDemandee } from '@/lib/useSectionDemandee';
import { EcranOnglet } from '@/components/chrome/EcranOnglet';
import { SectionAxes } from '../components/SectionAxes';
import { SectionScore } from '../components/SectionScore';
import { SectionParcours } from '../components/SectionParcours';

type Onglet = 'axes' | 'parcours' | 'elan';

/**
 * Pôle ② — Croissance (P0) : ce que le couple travaille dans la durée.
 *
 * Les confidences vivaient ici. Les notifications du serveur y mènent encore,
 * pour les applications d'avant : elles sont redirigées.
 */
export function CroissanceEcran() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  return section === 'confidences' ? <VersConfidences /> : <Croissance />;
}

function VersConfidences() {
  const router = useRouter();
  useEffect(() => {
    // L'onglet reste monté : le paramètre effacé, Croissance s'ouvre la fois d'après.
    router.setParams({ section: undefined });
    router.navigate('/confidences' as never);
  }, [router]);
  return null;
}

function Croissance() {
  const [onglet, setOnglet] = useState<Onglet>('axes');
  useSectionDemandee(SEGMENTS, setOnglet);

  return (
    <EcranOnglet section="Croissance">
      <EnTete titre="Grandir ensemble" />

      <Segments
        etiquette="Sections de la croissance"
        segments={SEGMENTS}
        actif={onglet}
        onChanger={setOnglet}
      />

      {onglet === 'axes' ? <SectionAxes /> : null}
      {onglet === 'parcours' ? <SectionParcours /> : null}
      {onglet === 'elan' ? <SectionScore /> : null}
    </EcranOnglet>
  );
}

const SEGMENTS = [
  { cle: 'axes', libelle: 'Axes' },
  { cle: 'parcours', libelle: 'Parcours' },
  { cle: 'elan', libelle: 'Notre élan' },
] as const satisfies readonly { cle: Onglet; libelle: string }[];
