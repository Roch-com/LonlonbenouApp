import { useState } from 'react';
import { EnTete, Segments } from '@/components/ui';
import { useSectionDemandee } from '@/lib/useSectionDemandee';
import { EcranOnglet } from '@/components/chrome/EcranOnglet';
import { useAutre } from '@/features/reglages/stores/sessionStore';
import { SectionAxes } from '../components/SectionAxes';
import { GardeModuleSensible } from '@/features/reglages/components/GardeModuleSensible';
import { SectionConfidences } from '../components/SectionConfidences';
import { SectionScore } from '../components/SectionScore';
import { SectionParcours } from '../components/SectionParcours';

type Onglet = 'axes' | 'confidences' | 'parcours' | 'elan';

/** Pôle ② — Communication profonde & croissance (P0). */
export function CroissanceEcran() {
  const autre = useAutre();
  const [onglet, setOnglet] = useState<Onglet>('axes');
  useSectionDemandee(SEGMENTS, setOnglet);

  return (
    <EcranOnglet section="Croissance">
      <EnTete
        titre="Se dire les choses"
        sousTitre={SOUS_TITRES[onglet](autre.prenom)}
      />

      <Segments
        etiquette="Sections de la croissance"
        segments={SEGMENTS}
        actif={onglet}
        onChanger={setOnglet}
      />

      {onglet === 'axes' ? <SectionAxes /> : null}
      {onglet === 'confidences' ? (
        <GardeModuleSensible module="confidences">
          <SectionConfidences />
        </GardeModuleSensible>
      ) : null}
      {onglet === 'parcours' ? <SectionParcours /> : null}
      {onglet === 'elan' ? <SectionScore /> : null}
    </EcranOnglet>
  );
}

const SEGMENTS = [
  { cle: 'axes', libelle: 'Axes' },
  { cle: 'confidences', libelle: 'Confidences' },
  { cle: 'parcours', libelle: 'Parcours' },
  { cle: 'elan', libelle: 'Notre élan' },
] as const satisfies readonly { cle: Onglet; libelle: string }[];

const SOUS_TITRES: Record<Onglet, (prenomAutre: string) => string> = {
  axes: (autre) => `Ce que vous décidez de regarder avec ${autre}.`,
  confidences: (autre) => `Ce que vous choisissez d’offrir à ${autre}.`,
  parcours: () => 'Des séances de cinq minutes, chacun de son côté puis ensemble.',
  elan: () => 'Vos gestes récents, à deux. Jamais une note de l’un ou de l’autre.',
};
