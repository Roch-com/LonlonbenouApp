import { EnTete } from '@/components/ui';
import { EcranModale } from '@/components/chrome';
import { ChoixTheme } from '../components/ChoixTheme';

export function ApparenceEcran() {
  return (
    <EcranModale section="Mon compte" retour>
      <EnTete titre="Apparence" />
      <ChoixTheme />
    </EcranModale>
  );
}
