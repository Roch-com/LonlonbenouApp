import { EnTete } from '@/components/ui';
import { EcranOnglet } from '@/components/chrome/EcranOnglet';
import { GardeModuleSensible } from '@/features/reglages/components/GardeModuleSensible';
import { SectionConfidences } from '../components/SectionConfidences';

/** Pôle ② — Espace de confidences (P0) : ce que l'on s'écrit au quotidien. */
export function ConfidencesEcran() {
  return (
    <EcranOnglet section="Confidences">
      <EnTete titre="Se dire les choses" />
      <GardeModuleSensible module="confidences">
        <SectionConfidences />
      </GardeModuleSensible>
    </EcranOnglet>
  );
}
