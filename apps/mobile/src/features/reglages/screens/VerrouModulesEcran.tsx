import { EnTete } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { VerrouDesModules } from '../components/VerrouDesModules';

export function VerrouModulesEcran() {
  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Verrou des modules" />
      <VerrouDesModules />
    </EcranModale>
  );
}
